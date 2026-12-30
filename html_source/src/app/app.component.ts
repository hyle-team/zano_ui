import { Component, NgZone, OnDestroy, OnInit, Renderer2, TemplateRef, ViewChild } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { BackendService, Commands } from '@api/services/backend.service';
import { Router } from '@angular/router';
import { VariablesService } from '@parts/services/variables.service';
import { IntToMoneyPipe } from '@parts/pipes';
import { BigNumber } from 'bignumber.js';
import { ModalService } from '@parts/services/modal.service';
import { StateKeys, Store } from '@store/store';
import { EMPTY, interval, of, Subject } from 'rxjs';
import { catchError, filter, map, retry, startWith, switchMap, takeUntil } from 'rxjs/operators';
import { hasOwnProperty } from '@parts/functions/has-own-property';
import { Dialog } from '@angular/cdk/dialog';
import { NoopScrollStrategy } from '@angular/cdk/overlay';
import { ZanoLoadersService } from '@parts/services/zano-loaders.service';
import { ParamsCallRpc } from '@api/models/call_rpc.model';
import { BreakpointObserver, Breakpoints, BreakpointState } from '@angular/cdk/layout';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from '@api/services/api.service';
import { VerifiedAssetInfoWhitelist } from '@api/models/assets.model';
import { WalletsService } from '@parts/services/wallets.service';
import { WrapInfo } from '@api/models/wrap-info';
import { AliasInfo } from '@api/models/alias.model';
import { getDeeplinkAmountError, parseDeeplinkString } from '@parts/utils/parse-deeplink-string';
import { DeeplinkModalComponent } from '@parts/modals/deeplink-modal/deeplink-modal.component';
import { AppSettings } from '@parts/interfaces/app-settings.interface';

@Component({
    selector: 'app-root',
    templateUrl: './app.component.html',
})
export class AppComponent implements OnInit, OnDestroy {
    @ViewChild('amountErrorDialog', { static: true }) private amountErrorDialog: TemplateRef<unknown>;

    onQuitRequest = false;

    firstOnlineState = false;

    translateUsed = false;

    needOpenWallets = [];

    displayNameMap = new Map([
        [Breakpoints.XSmall, 'XSmall'],
        [Breakpoints.Small, 'Small'],
        [Breakpoints.Medium, 'Medium'],
        [Breakpoints.Large, 'Large'],
        [Breakpoints.XLarge, 'XLarge'],
    ]);

    readonly allowedDaemonStates = [0, 1, 2, 6];

    readonly loadingDaemonStates = [3, 4, 5];

    private _destroy$: Subject<void> = new Subject<void>();

    constructor(
        public variablesService: VariablesService,
        public zanoLoadersService: ZanoLoadersService,
        private _translateService: TranslateService,
        private _renderer2: Renderer2,
        private _backendService: BackendService,
        private _router: Router,
        private _ngZone: NgZone,
        private _intToMoneyPipe: IntToMoneyPipe,
        private _modalService: ModalService,
        private _store: Store,
        private _dialog: Dialog,
        private _matDialog: MatDialog,
        private _apiService: ApiService,
        private _walletsService: WalletsService,
        private _breakpointObserver: BreakpointObserver
    ) {
        this._initTranslate();
        this._initResponsiveClasses();
    }

    get loadingMessageKey(): string {
        switch (this.variablesService.daemon_state) {
            case 3:
                return 'SIDEBAR.SYNCHRONIZATION.LOADING';
            case 4:
                return 'SIDEBAR.SYNCHRONIZATION.ERROR';
            case 5:
                return 'SIDEBAR.SYNCHRONIZATION.COMPLETE';
            default:
                return '';
        }
    }

    ngOnInit(): void {
        this._backendService.initService().subscribe({
            next: (initMessage) => {
                console.group('----------------- Init message -----------------');
                console.log(initMessage);
                console.groupEnd();

                this._backendService.webkitLaunchedScript();

                this._backendService.start_backend(false, '127.0.0.1', 11512);
                this._backendService.getOptions();

                this._backendService.eventSubscribe(Commands.quit_requested, () => {
                    if (this.onQuitRequest) {
                        return;
                    }

                    this._dialog.closeAll();
                    this._matDialog.closeAll();

                    this.needOpenWallets = [];
                    this.variablesService.daemon_state = 5;

                    const saveFunction = (): void => {
                        this._backendService.storeAppData((): void => {
                            const recursionCloseWallets = (): void => {
                                if (this.variablesService.wallets.length > 0) {
                                    const lastIndex = this.variablesService.wallets.length - 1;
                                    this._backendService.closeWallet(this.variablesService.wallets[lastIndex].wallet_id, () => {
                                        this.variablesService.wallets.splice(lastIndex, 1);
                                        recursionCloseWallets();
                                    });
                                } else {
                                    this._ngZone.run(() => {
                                        this._backendService.quitRequest();
                                    });
                                }
                            };
                            recursionCloseWallets();
                        });
                    };
                    if (this.variablesService.appPass) {
                        this._backendService.storeSecureAppData(saveFunction);
                    } else {
                        saveFunction();
                    }

                    this.onQuitRequest = true;
                });

                this._backendService.eventSubscribe(Commands.update_wallet_status, (data) => {
                    console.log('----------------- update_wallet_status -----------------');
                    console.log(data);

                    const wallet_state = data.wallet_state;
                    const is_mining = data.is_mining;
                    const wallet = this.variablesService.getWallet(data.wallet_id);
                    // 1-synch, 2-ready, 3 - error
                    if (wallet) {
                        this._ngZone.run(() => {
                            wallet.loaded = false;
                            wallet.staking = is_mining;
                            if (wallet_state === 2) {
                                // ready
                                wallet.loaded = true;
                            }
                            if (wallet_state === 3) {
                                // error
                                // wallet.error = true;
                            }
                            wallet.balances = data.balances;
                            wallet.mined_total = data.minied_total;
                            wallet.current_pos_attempts = data.current_pos_attempts;
                            wallet.est_iterations_per_pos_block = data.est_iterations_per_pos_block;
                            wallet.alias_available = data.is_alias_operations_available;
                            wallet.has_bare_unspent_outputs = data.has_bare_unspent_outputs;
                            this.variablesService.posStatusUpdated$.next(wallet.wallet_id);
                        });
                    }
                });

                this._backendService.eventSubscribe(Commands.wallet_sync_progress, (data) => {
                    console.log('----------------- wallet_sync_progress -----------------');
                    console.log(data);
                    const wallet = this.variablesService.getWallet(data.wallet_id);
                    if (wallet) {
                        this._ngZone.run(() => {
                            wallet.progress = data.progress < 0 ? 0 : data.progress > 100 ? 100 : data.progress;
                            if (!this.variablesService.sync_started) {
                                this.variablesService.sync_started = true;
                                this.variablesService.sync_wallets[wallet.wallet_id] = true;
                            }
                            this._addToStore(wallet, true); // subscribe on data
                            if (wallet.progress === 0) {
                                wallet.loaded = false;
                            } else if (wallet.progress === 100) {
                                wallet.loaded = true;
                                this._addToStore(wallet, false);
                                this.variablesService.sync_started = false;
                                this.variablesService.sync_wallets[wallet.wallet_id] = false;
                                if (!wallet.first_sync_stored) {
                                    wallet.first_sync_stored = true;
                                    this._backendService.storeWallet(wallet.wallet_id, (status, response_data) => {
                                        console.log('----------------- storeWallet -----------------', { status, response_data });
                                    });
                                }
                            }
                        });
                    }
                });

                this._backendService.eventSubscribe(Commands.update_daemon_state, (data) => {
                    console.log('----------------- update_daemon_state -----------------');
                    console.log('DAEMON:' + data.daemon_network_state);
                    console.log(data);
                    this._ngZone.run(() => {
                        // this.variablesService.exp_med_ts = data['expiration_median_timestamp'] + 600 + 1;
                        this.variablesService.setExpMedTs(data['expiration_median_timestamp'] + 600 + 1);
                        this.variablesService.net_time_delta_median = data.net_time_delta_median;
                        this.variablesService.last_build_available = data.last_build_available;
                        this.variablesService.last_build_displaymode = data.last_build_displaymode;
                        this.variablesService.setHeightApp(data.height);
                        this.variablesService.setHeightMax(data.max_net_seen_height);

                        this.variablesService.setDownloadedBytes(data.downloaded_bytes);
                        this.variablesService.setTotalBytes(data.download_total_data_size);
                        const daemon_state: number = data['daemon_network_state'];
                        this.variablesService.daemon_state = daemon_state;
                        this.variablesService.daemon_state$.next(daemon_state);

                        if (data['daemon_network_state'] === 1) {
                            const max = data['max_net_seen_height'] - data['synchronization_start_height'];
                            const current = data.height - data['synchronization_start_height'];
                            const return_val = Math.floor(((current * 100) / max) * 100) / 100;
                            if (max === 0 || return_val < 0) {
                                this.variablesService.sync.progress_value = 0;
                                this.variablesService.sync.progress_value_text = '0.00';
                                this.variablesService.sync.blocks.current = 0;
                                this.variablesService.sync.blocks.max = 0;
                            } else if (return_val >= 100) {
                                this.variablesService.sync.progress_value = 100;
                                this.variablesService.sync.progress_value_text = '99.99';
                                this.variablesService.sync.blocks.current = current;
                                this.variablesService.sync.blocks.max = max;
                            } else {
                                this.variablesService.sync.progress_value = return_val;
                                this.variablesService.sync.progress_value_text = return_val.toFixed(2);
                                this.variablesService.sync.blocks.current = current;
                                this.variablesService.sync.blocks.max = max;
                            }
                        }

                        if (data['daemon_network_state'] === 6) {
                            const max = data['download_total_data_size'];
                            const current = data['downloaded_bytes'];
                            const return_val = Math.floor((current / max) * 100);
                            if (max === 0 || return_val < 0) {
                                this.variablesService.download.progress_value = 0;
                                this.variablesService.download.progress_value_text = '0.00';
                            } else if (return_val >= 100) {
                                this.variablesService.download.progress_value = 100;
                                this.variablesService.download.progress_value_text = '99.99';
                            } else {
                                this.variablesService.download.progress_value = return_val;
                                this.variablesService.download.progress_value_text = return_val.toFixed(2);
                            }
                        }

                        if (!this.firstOnlineState && data['daemon_network_state'] === 2) {
                            this._walletsService.loadAliasInfoListForWallets();
                            this._backendService.getDefaultFee((status_fee, data_fee) => {
                                this.variablesService.default_fee_big = new BigNumber(data_fee);
                                this.variablesService.default_fee = this._intToMoneyPipe.transform(data_fee);
                            });
                            this.firstOnlineState = true;
                        }
                    });
                });

                this._backendService.eventSubscribe(Commands.money_transfer, (data) => {
                    console.log('----------------- money_transfer -----------------');
                    console.log(data);

                    if (!data.ti) {
                        return;
                    }

                    const wallet_id = data.wallet_id;
                    const tr_info = data.ti;

                    const wallet = this.variablesService.getWallet(wallet_id);
                    if (wallet) {
                        if (wallet.history.length > 40) {
                            wallet.history.splice(40, 1);
                        }
                        this._ngZone.run(() => {
                            wallet.balances = data.balances;

                            if (tr_info.tx_type === 6) {
                                this.variablesService.refreshStakingEvent$.next();
                            }

                            let tr_exists = wallet.excluded_history.some((elem) => elem.tx_hash === tr_info.tx_hash);
                            tr_exists = !tr_exists ? wallet.history.some((elem) => elem.tx_hash === tr_info.tx_hash) : tr_exists;

                            if (wallet.currentPage === 1) {
                                wallet.prepareHistory([tr_info]);
                                if (wallet.restore) {
                                    wallet.total_history_item = wallet.history.length;
                                    wallet.totalPages = Math.ceil(wallet.total_history_item / this.variablesService.count);
                                    wallet.totalPages > this.variablesService.maxPages
                                        ? (wallet.pages = new Array(5).fill(1).map((value, index) => value + index))
                                        : (wallet.pages = new Array(wallet.totalPages).fill(1).map((value, index) => value + index));
                                }
                            }

                            if (hasOwnProperty(tr_info, 'contract')) {
                                const exp_med_ts = this.variablesService.exp_med_ts;
                                const height_app = this.variablesService.height_app;
                                const contract = tr_info.contract[0];
                                if (tr_exists) {
                                    for (let i = 0; i < wallet.contracts.length; i++) {
                                        if (
                                            wallet.contracts[i].contract_id === contract.contract_id &&
                                            wallet.contracts[i].is_a === contract.is_a
                                        ) {
                                            wallet.contracts[i].cancel_expiration_time = contract.cancel_expiration_time;
                                            wallet.contracts[i].expiration_time = contract.expiration_time;
                                            wallet.contracts[i].height = contract.height;
                                            wallet.contracts[i].timestamp = contract.timestamp;
                                            break;
                                        }
                                    }
                                    // $rootScope.getContractsRecount();
                                    return;
                                }

                                if (contract.state === 1 && contract.expiration_time < exp_med_ts) {
                                    contract.state = 110;
                                } else if (contract.state === 5 && contract.cancel_expiration_time < exp_med_ts) {
                                    contract.state = 130;
                                } else if (contract.state === 1) {
                                    const searchResult2 = this.variablesService.settings.notViewedContracts.find(
                                        (elem) =>
                                            elem.state === 110 && elem.is_a === contract.is_a && elem.contract_id === contract.contract_id
                                    );
                                    if (searchResult2) {
                                        if (searchResult2.time === contract.expiration_time) {
                                            contract.state = 110;
                                        } else {
                                            for (let j = 0; j < this.variablesService.settings.notViewedContracts.length; j++) {
                                                if (
                                                    this.variablesService.settings.notViewedContracts[j].contract_id ===
                                                        contract.contract_id &&
                                                    this.variablesService.settings.notViewedContracts[j].is_a === contract.is_a
                                                ) {
                                                    this.variablesService.settings.notViewedContracts.splice(j, 1);
                                                    break;
                                                }
                                            }
                                            for (let j = 0; j < this.variablesService.settings.viewedContracts.length; j++) {
                                                if (
                                                    this.variablesService.settings.viewedContracts[j].contract_id ===
                                                        contract.contract_id &&
                                                    this.variablesService.settings.viewedContracts[j].is_a === contract.is_a
                                                ) {
                                                    this.variablesService.settings.viewedContracts.splice(j, 1);
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                } else if (contract.state === 2 && (contract.height === 0 || height_app - contract.height < 10)) {
                                    contract.state = 201;
                                } else if (contract.state === 2) {
                                    const searchResult3 = this.variablesService.settings.viewedContracts.some(
                                        (elem) =>
                                            elem.state === 120 && elem.is_a === contract.is_a && elem.contract_id === contract.contract_id
                                    );
                                    if (searchResult3) {
                                        contract.state = 120;
                                    }
                                } else if (contract.state === 5) {
                                    const searchResult4 = this.variablesService.settings.notViewedContracts.find(
                                        (elem) =>
                                            elem.state === 130 && elem.is_a === contract.is_a && elem.contract_id === contract.contract_id
                                    );
                                    if (searchResult4) {
                                        if (searchResult4.time === contract.cancel_expiration_time) {
                                            contract.state = 130;
                                        } else {
                                            for (let j = 0; j < this.variablesService.settings.notViewedContracts.length; j++) {
                                                if (
                                                    this.variablesService.settings.notViewedContracts[j].contract_id ===
                                                        contract.contract_id &&
                                                    this.variablesService.settings.notViewedContracts[j].is_a === contract.is_a
                                                ) {
                                                    this.variablesService.settings.notViewedContracts.splice(j, 1);
                                                    break;
                                                }
                                            }
                                            for (let j = 0; j < this.variablesService.settings.viewedContracts.length; j++) {
                                                if (
                                                    this.variablesService.settings.viewedContracts[j].contract_id ===
                                                        contract.contract_id &&
                                                    this.variablesService.settings.viewedContracts[j].is_a === contract.is_a
                                                ) {
                                                    this.variablesService.settings.viewedContracts.splice(j, 1);
                                                    break;
                                                }
                                            }
                                        }
                                    }
                                } else if (contract.state === 6 && (contract.height === 0 || height_app - contract.height < 10)) {
                                    contract.state = 601;
                                }

                                const searchResult = this.variablesService.settings.viewedContracts.some(
                                    (elem) =>
                                        elem.state === contract.state &&
                                        elem.is_a === contract.is_a &&
                                        elem.contract_id === contract.contract_id
                                );
                                contract.is_new = !searchResult;

                                let findContract = false;
                                for (let i = 0; i < wallet.contracts.length; i++) {
                                    if (
                                        wallet.contracts[i].contract_id === contract.contract_id &&
                                        wallet.contracts[i].is_a === contract.is_a
                                    ) {
                                        for (const prop in contract) {
                                            if (hasOwnProperty(contract, prop)) {
                                                wallet.contracts[i][prop] = contract[prop];
                                            }
                                        }
                                        findContract = true;
                                        break;
                                    }
                                }
                                if (findContract === false) {
                                    wallet.contracts.push(contract);
                                }
                                // wallet.recountNewContracts();
                            }
                        });
                    }
                });

                this._backendService.backendObject[Commands.handle_deeplink_click].connect((data) => {
                    console.log('----------------- handle_deeplink_click -----------------');
                    console.log(data);
                    this._ngZone.run(() => {
                        if (data) {
                            if (this.variablesService.appLogin !== true) {
                                this._modalService.prepareModal('info', 'DEEPLINK.LABELS.LABEL15');
                                return;
                            }

                            const { daemon_state, sync_started } = this.variablesService;
                            if (daemon_state !== 2 || sync_started) {
                                this._modalService.prepareModal('info', 'SYNC_MODAL.LABELS.LABEL1');
                                return;
                            }

                            const availableWallets = this.variablesService.wallets.filter(
                                (wallet) => !wallet.is_watch_only || !wallet.is_auditable || wallet.loaded
                            );
                            if (!availableWallets.length) {
                                this._modalService.prepareModal('info', 'DEEPLINK.LABELS.LABEL12');
                                return;
                            }

                            const deeplinkResponse = parseDeeplinkString(data);

                            if (!deeplinkResponse) {
                                this._modalService.prepareModal('error', 'ERRORS.DEEPLINK_FORMAT_NOT_SUPPORTED');
                                return;
                            }

                            const isDeeplinkDialogOpened = this._matDialog.openDialogs.some(
                                ({ componentInstance }) => componentInstance instanceof DeeplinkModalComponent
                            );

                            if (isDeeplinkDialogOpened) {
                                this._modalService.prepareModal('info', 'DEEPLINK.LABELS.LABEL13');
                                return;
                            }

                            const amountError = getDeeplinkAmountError(deeplinkResponse, availableWallets);
                            if (amountError) {
                                const excessStart = amountError.amount.indexOf('.') + 1 + amountError.limit;
                                this._matDialog.open(this.amountErrorDialog, {
                                    data: { ...amountError, excessStart },
                                    maxWidth: '52rem',
                                    role: 'alertdialog',
                                    scrollStrategy: new NoopScrollStrategy(),
                                    ariaLabelledBy: 'deeplink-amount-title',
                                    ariaDescribedBy: 'deeplink-amount-details',
                                });
                                return;
                            }

                            this._matDialog.open(DeeplinkModalComponent, {
                                data: deeplinkResponse,
                                ariaLabel: this._translateService.instant('DEEPLINK.LABELS.LABEL1'),
                            });
                        }
                    });
                });

                this._backendService.eventSubscribe(Commands.money_transfer_cancel, (data) => {
                    console.log('----------------- money_transfer_cancel -----------------');
                    console.log(data);

                    if (!data.ti) {
                        return;
                    }

                    const wallet_id = data.wallet_id;
                    const tr_info = data.ti;
                    const wallet = this.variablesService.getWallet(wallet_id);

                    if (wallet) {
                        if (hasOwnProperty(tr_info, 'contract')) {
                            for (let i = 0; i < wallet.contracts.length; i++) {
                                if (
                                    wallet.contracts[i].contract_id === tr_info.contract[0].contract_id &&
                                    wallet.contracts[i].is_a === tr_info.contract[0].is_a
                                ) {
                                    if (wallet.contracts[i].state === 1 || wallet.contracts[i].state === 110) {
                                        wallet.contracts[i].is_new = true;
                                        wallet.contracts[i].state = 140;
                                        // wallet.recountNewContracts();
                                    }
                                    break;
                                }
                            }
                        }

                        wallet.removeFromHistory(tr_info.tx_hash);

                        let error_tr = '';
                        switch (tr_info.tx_type) {
                            case 0:
                                error_tr =
                                    this._translateService.instant('ERRORS.TX_TYPE_NORMAL') +
                                    '<br>' +
                                    tr_info.tx_hash +
                                    '<br>' +
                                    wallet.name +
                                    '<br>' +
                                    wallet.address +
                                    '<br>' +
                                    this._translateService.instant('ERRORS.TX_TYPE_NORMAL_TO') +
                                    ' ' +
                                    this._intToMoneyPipe.transform(tr_info.amount) +
                                    ' ' +
                                    this._translateService.instant('ERRORS.TX_TYPE_NORMAL_END');
                                break;
                            case 1:
                                // this._translateService.instant('ERRORS.TX_TYPE_PUSH_OFFER');
                                break;
                            case 2:
                                // this._translateService.instant('ERRORS.TX_TYPE_UPDATE_OFFER');
                                break;
                            case 3:
                                // this._translateService.instant('ERRORS.TX_TYPE_CANCEL_OFFER');
                                break;
                            case 4:
                                error_tr =
                                    this._translateService.instant('ERRORS.TX_TYPE_NEW_ALIAS') +
                                    '<br>' +
                                    tr_info.tx_hash +
                                    '<br>' +
                                    wallet.name +
                                    '<br>' +
                                    wallet.address +
                                    '<br>' +
                                    this._translateService.instant('ERRORS.TX_TYPE_NEW_ALIAS_END');
                                break;
                            case 5:
                                error_tr =
                                    this._translateService.instant('ERRORS.TX_TYPE_UPDATE_ALIAS') +
                                    '<br>' +
                                    tr_info.tx_hash +
                                    '<br>' +
                                    wallet.name +
                                    '<br>' +
                                    wallet.address +
                                    '<br>' +
                                    this._translateService.instant('ERRORS.TX_TYPE_NEW_ALIAS_END');
                                break;
                            case 6:
                                error_tr = this._translateService.instant('ERRORS.TX_TYPE_COIN_BASE');
                                break;
                        }
                        if (error_tr) {
                            this._modalService.prepareModal('error', error_tr);
                        }
                    }
                });

                this._backendService.eventSubscribe(Commands.on_core_event, (data) => {
                    console.log('----------------- on_core_event -----------------');
                    console.log(data);

                    this._ngZone.run(() => {
                        data = JSON.parse(data);

                        if (data.events != null) {
                            for (let i = 0, length = data.events.length; i < length; i++) {
                                switch (data.events[i].method) {
                                    case 'CORE_EVENT_BLOCK_ADDED':
                                        break;
                                    case 'CORE_EVENT_ADD_ALIAS':
                                        this._handlerCoreEventAddAlias(data, i);
                                        break;
                                    case 'CORE_EVENT_UPDATE_ALIAS':
                                        this._handlerCoreEventUpdateAlias(data, i);
                                        break;
                                    default:
                                        break;
                                }
                            }
                        }
                    });
                });

                interval(30000)
                    .pipe(takeUntil(this._destroy$))
                    .subscribe({
                        next: () => {
                            this.variablesService.wallets.forEach((wallet) => {
                                wallet.contracts.forEach((contract) => {
                                    if (
                                        contract.state === 201 &&
                                        contract.height !== 0 &&
                                        this.variablesService.height_app - contract.height >= 10
                                    ) {
                                        contract.state = 2;
                                        contract.is_new = true;
                                        console.warn('need check state in contracts');
                                    } else if (
                                        contract.state === 601 &&
                                        contract.height !== 0 &&
                                        this.variablesService.height_app - contract.height >= 10
                                    ) {
                                        contract.state = 6;
                                        contract.is_new = true;
                                    }
                                });
                            });
                        },
                    });

                this.variablesService.getExpMedTsEvent.pipe(takeUntil(this._destroy$)).subscribe({
                    next: (newTimestamp: number) => {
                        this.variablesService.wallets.forEach((wallet) => {
                            wallet.contracts.forEach((contract) => {
                                if (contract.state === 1 && contract.expiration_time <= newTimestamp) {
                                    contract.state = 110;
                                    contract.is_new = true;
                                } else if (contract.state === 5 && contract.cancel_expiration_time <= newTimestamp) {
                                    contract.state = 130;
                                    contract.is_new = true;
                                }
                            });
                        });
                    },
                });

                this._backendService.getAppData((_, data: Partial<AppSettings> = {}) => {
                    /* Update settings */
                    if (Object.keys(data).length !== 0) {
                        this.variablesService.applySettings(data);
                    }

                    /* Apply Settings */
                    this.variablesService.applySettings({ appUseTor: false }); // TODO: Delete this line after return appUseTor

                    const {
                        settings: { isDarkTheme, scale, language, appLog, appUseTor, wallets },
                    } = this.variablesService;
                    const persistedWallets = Array.isArray(wallets) ? wallets.filter(Boolean) : [];

                    this._renderer2.setStyle(document.documentElement, 'font-size', scale);
                    this._renderer2.setAttribute(document.documentElement, 'class', isDarkTheme ? 'dark' : 'light');

                    this._translateService.use(language);
                    this._setBackendLocalization();

                    this._backendService.setLogLevel(appLog);
                    this._backendService.setEnableTor(appUseTor);

                    /* Navigation */
                    if (this._router.url !== '/login') {
                        this._backendService.haveSecureAppData((statusPass) => {
                            console.log('--------- haveSecureAppData ----------', statusPass);
                            if (statusPass) {
                                this._ngZone.run(() => {
                                    this._router.navigate(['/login'], {
                                        queryParams: { type: 'auth' },
                                    });
                                });
                            } else if (persistedWallets.length === 0) {
                                this._ngZone.run(() => {
                                    this._router.navigate([`auth/no-wallet`]).then();
                                });
                            } else {
                                if (Object.keys(data).length !== 0) {
                                    this.needOpenWallets = [...persistedWallets];
                                    this._ngZone.run(() => {
                                        this.variablesService.appLogin = true;
                                        this._router.navigate(['/']);
                                    });
                                } else {
                                    this._ngZone.run(() => {
                                        this._router.navigate(['/login'], {
                                            queryParams: { type: 'reg' },
                                        });
                                    });
                                }
                            }
                        });
                    }
                });

                this._backendService.dispatchAsyncCallResult();

                this._backendService.handleCurrentActionState();

                this._getVersion();

                this._getInfo();

                this._initWrapInfoPolling();

                this._backendService.isRemnoteNodeModePreconfigured((is_remote_node: boolean) => {
                    this.variablesService.is_remote_node = is_remote_node;
                });

                interval(10000)
                    .pipe(takeUntil(this._destroy$))
                    .subscribe(() => {
                        this._backendService.getOptions();
                        this._getZanoCurrentSupply();
                    });
            },
            error: (error) => {
                console.error(error);
            },
        });

        this._initAssetPricePolling();
        this._initThemeSubscription();
    }

    ngOnDestroy(): void {
        this._destroy$.next();
        this._destroy$.complete();
    }

    private _setBackendLocalization(): void {
        if (this.translateUsed) {
            const strings: string[] = [
                'BACKEND_LOCALIZATION.QUIT',
                'BACKEND_LOCALIZATION.IS_RECEIVED',
                'BACKEND_LOCALIZATION.IS_CONFIRMED',
                'BACKEND_LOCALIZATION.INCOME_TRANSFER_UNCONFIRMED',
                'BACKEND_LOCALIZATION.INCOME_TRANSFER_CONFIRMED',
                'BACKEND_LOCALIZATION.MINED',
                'BACKEND_LOCALIZATION.LOCKED',
                'BACKEND_LOCALIZATION.IS_MINIMIZE',
                'BACKEND_LOCALIZATION.RESTORE',
                'BACKEND_LOCALIZATION.TRAY_MENU_SHOW',
                'BACKEND_LOCALIZATION.TRAY_MENU_MINIMIZE',
            ].map((key) => this._translateService.instant(key));

            const {
                settings: { language: language_title },
            } = this.variablesService;

            this._backendService.setBackendLocalization(strings, language_title);
        } else {
            console.warn('Wait Translate Use');
            setTimeout(() => {
                this._setBackendLocalization();
            }, 10000);
        }
    }

    private _handlerCoreEventUpdateAlias(data, i: number): void {
        const eventDetails = data.events[i].details;
        const { details, old_address } = eventDetails;
        const { address: newAddress } = details;

        this._updateAliasInfoListByAddress(newAddress);

        if (old_address && old_address !== newAddress) {
            this._updateAliasInfoListByAddress(old_address);
        }
    }

    private _handlerCoreEventAddAlias(data, i: number): void {
        const aliasInfo: AliasInfo = data.events[i].details;
        if (!aliasInfo) return;

        const { address } = aliasInfo;

        this._updateAliasInfoListByAddress(address);
    }

    private _updateAliasInfoListByAddress(address: string): void {
        const wallet = this._walletsService.getOpenedWalletByAddress(address);

        if (wallet) {
            this._walletsService.loadAliasInfoList(wallet);
        }
    }

    private _addToStore(wallet, boolean): void {
        const value = this._store.state.sync;
        if (value && value.length > 0) {
            const sync = value.filter((item) => item.wallet_id === wallet.wallet_id);
            if (sync && sync.length > 0) {
                const result = value.map((item) => {
                    if (item.wallet_id === wallet.wallet_id) {
                        return { sync: boolean, wallet_id: wallet.wallet_id };
                    } else {
                        return item;
                    }
                });
                this._store.set(StateKeys.sync, result);
            } else {
                value.push({ sync: boolean, wallet_id: wallet.wallet_id });
                this._store.set(StateKeys.sync, value);
            }
        } else {
            this._store.set(StateKeys.sync, [{ sync: boolean, wallet_id: wallet.wallet_id }]);
        }
    }

    private _getVersion(): void {
        this._backendService.getVersion((version, type, error) => {
            this._ngZone.run(() => {
                console.group('----------------- Build info -----------------');
                if (error) {
                    console.error(error);
                } else {
                    const isTestnet: boolean = type === 'testnet';
                    const buildVersion = isTestnet ? `${version} TESTNET` : version;

                    console.log('Version:', buildVersion);
                    console.log('Type:', type);

                    this.variablesService.buildVersion = buildVersion;
                    this.variablesService.testnet = isTestnet;
                    this.variablesService.networkType = type;

                    this._loadVerifiedAssetInfoWhitelist(type);
                }
                console.groupEnd();
            });
        });
    }

    private _loadVerifiedAssetInfoWhitelist(type: 'mainnet' | 'testnet'): void {
        interval(600000)
            .pipe(
                startWith(0),
                switchMap(() =>
                    this._apiService.getAssetInfoWhitelist(type).pipe(
                        retry(2),
                        switchMap(({ body, headers, status }) => {
                            const signatures = headers.getAll('Zano-Whitelist-Signature');
                            if (status !== 200 || !body || !signatures || signatures.length !== 1) {
                                return EMPTY;
                            }

                            return this._backendService.verifyAssetsWhitelist(body, signatures[0]).pipe(
                                filter((verified) => verified === true),
                                map(() => {
                                    const payload: { assets?: VerifiedAssetInfoWhitelist } | null = JSON.parse(
                                        new TextDecoder('utf-8', { fatal: true }).decode(body)
                                    );
                                    if (!Array.isArray(payload?.assets)) {
                                        throw new Error('Invalid asset whitelist');
                                    }
                                    return payload.assets;
                                })
                            );
                        }),
                        catchError(() => EMPTY)
                    )
                ),
                takeUntil(this._destroy$)
            )
            .subscribe({
                next: (assets) => {
                    this.variablesService.verifiedAssetInfoWhitelist = assets;
                    this._walletsService.setVerifiedAssetInfoWhitelist(assets);
                },
            });
    }

    private _getInfo(): void {
        interval(60000)
            .pipe(startWith(0), takeUntil(this._destroy$))
            .subscribe({
                next: () => {
                    const params = {
                        jsonrpc: '2.0',
                        method: 'getinfo',
                    };

                    this._backendService.call_rpc(params, (status, response_data) => {
                        this._ngZone.run(() => {
                            this.variablesService.info$.next(response_data.result);
                        });
                    });
                },
            });
    }

    private _getZanoCurrentSupply(): void {
        const params: ParamsCallRpc = {
            jsonrpc: '2.0',
            id: 0,
            method: 'getinfo',
            params: {
                flags: 1024,
            },
        };

        this._backendService.call_rpc(params, (status, response_data) => {
            this._ngZone.run(() => {
                this.variablesService.zano_current_supply = response_data?.['result']?.['total_coins'];
            });
        });
    }

    private _initTranslate(): void {
        const supportedLanguages: string[] = ['en', 'fr', 'de', 'it', 'id', 'pt'];
        const defaultLanguage: string = supportedLanguages[0];

        this._translateService.addLangs(supportedLanguages);
        this._translateService.setDefaultLang(defaultLanguage);

        this._translateService
            .use(defaultLanguage)
            .pipe(takeUntil(this._destroy$))
            .subscribe({
                next: () => {
                    this.translateUsed = true;
                },
                error: (error) => {
                    console.error(error);
                },
            });
    }

    private _initResponsiveClasses(): void {
        this._breakpointObserver
            .observe([
                Breakpoints.XSmall, // XSmall	(max-width: 599.98px)
                Breakpoints.Small, // Small	(min-width: 600px) and (max-width: 959.98px)
                Breakpoints.Medium, // Medium	(min-width: 960px) and (max-width: 1279.98px)
                Breakpoints.Large, // Large	(min-width: 1280px) and (max-width: 1919.98px)
                Breakpoints.XLarge, // XLarge	(min-width: 1920px)
            ])
            .pipe(takeUntil(this._destroy$))
            .subscribe({
                next: (result: BreakpointState) => {
                    for (const query of Object.keys(result.breakpoints)) {
                        if (result.breakpoints[query]) {
                            const currentScreenSizeClass = this.displayNameMap.get(query) ?? '';

                            document.body.classList.remove(...this.displayNameMap.values());
                            document.body.classList.add(currentScreenSizeClass);
                        }
                    }
                },
            });
    }

    private _initWrapInfoPolling(): void {
        interval(180000)
            .pipe(
                startWith(0),
                switchMap(() =>
                    this._apiService.getWrapInfo().pipe(
                        retry(2),
                        catchError((error) => {
                            this.variablesService.is_wrap_info_service_inactive$.next(true);
                            this._backendService.printLog({
                                is_wrap_info_service_inactive: true,
                                wrap_info_error: error,
                            });
                            return of(null);
                        })
                    )
                ),
                takeUntil(this._destroy$)
            )
            .subscribe({
                next: (wrap_info: WrapInfo | null) => {
                    if (wrap_info) {
                        this.variablesService.is_wrap_info_service_inactive$.next(false);
                        this.variablesService.wrap_info$.next(wrap_info);

                        this._backendService.printLog({
                            is_wrap_info_service_inactive: false,
                            wrap_info,
                        });
                    }
                },
            });
    }

    private _initAssetPricePolling(): void {
        interval(600000)
            .pipe(takeUntil(this._destroy$))
            .subscribe({
                next: () => {
                    this.variablesService.loadCurrentPriceForAllAssets();
                },
            });
    }

    private _initThemeSubscription(): void {
        this.variablesService.isDarkTheme$.pipe(takeUntil(this._destroy$)).subscribe({
            next: (isDarkTheme) => {
                this._renderer2.setAttribute(document.documentElement, 'class', isDarkTheme ? 'dark' : 'light');
            },
        });
    }
}
