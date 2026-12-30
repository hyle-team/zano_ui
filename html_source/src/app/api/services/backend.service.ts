import { Injectable, NgZone } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';
import { VariablesService } from '@parts/services/variables.service';
import { ModalService } from '@parts/services/modal.service';
import { extractErrorCode } from '@parts/utils/extract-error-code';
import { MoneyToIntPipe } from '@parts/pipes/money-to-int-pipe/money-to-int.pipe';

import JSONBigNumber from 'json-bignumber';
import { BigNumber } from 'bignumber.js';
import {
    AssetInfo,
    AssetsWhitelistGetResponseData,
    ParamsAddCustomAssetId,
    ParamsRemoveCustomAssetId,
    ResponseAddCustomAssetId,
    ResponseRemoveCustomAssetId,
} from '@api/models/assets.model';
import { AliasInfo, AliasLookupCallback, AliasLookupParams } from '@api/models/alias.model';
import { TransferParams } from '@api/models/transfer.model';
import { ParamsCallRpc, ResponseCallRpc } from '@api/models/call_rpc.model';
import { ResponseGetAssetInfo, ResultSplitIntegratedAddress, ResponseStoreWallet } from '@api/models/rpc.models';
import { WalletInfo } from '@api/models/wallet-info.model';
import { LogFilesResponse, LogFilesSizeResponse } from '@api/models/log-files.model';

export interface PramsObj {
    [key: string]: any;
}

export type PramsArray = (string | PramsObj)[];

export type Params = string | PramsObj | PramsArray;

export enum ParamsType {
    array = 'array',
    object = 'object',
    string = 'string',
}

export const getParamsType = (value: Params): ParamsType | null => {
    if (!value) {
        return null;
    }
    const array: false | ParamsType.array = Array.isArray(value) && ParamsType.array;
    const object: false | ParamsType = Object.keys(ParamsType).includes(typeof value) && ParamsType[typeof value];
    return array || object || null;
};

export type ConvertersObjectForTypes = {
    [key in ParamsType]: (value: Params) => string | string[];
};

export const convertersObjectForTypes: ConvertersObjectForTypes = {
    [ParamsType.string]: (value: string): string => value,
    [ParamsType.object]: (value: PramsObj): string => JSONBigNumber.stringify(value),
    [ParamsType.array]: (value: PramsArray): string[] =>
        value.map((v) => {
            return typeof v === ParamsType.string ? (v as string) : JSONBigNumber.stringify(v);
        }),
};

export const convertorParams = (value: Params): string | string[] => {
    const type: ParamsType = getParamsType(value);
    return convertersObjectForTypes[type](value);
};

export interface ResponseAsyncTransfer {
    error_code: string | 'NOT_ENOUGH_MONEY' | 'OK';
    response_data: {
        success: boolean;
        tx_blob_size: number;
        tx_hash: string;
    };
}

export interface AsyncCommandResults<T = any> {
    job_id: number;
    response: T;
}

export enum StatusCurrentActionState {
    STATE_SENDING = 'STATE_SENDING',
    STATE_SENT_SUCCESS = 'STATE_SENT_SUCCESS',
    STATE_SEND_FAILED = 'STATE_SEND_FAILED',
    STATE_INITIALIZING = 'STATE_INITIALIZING',
    STATE_DOWNLOADING_CONSENSUS = 'STATE_DOWNLOADING_CONSENSUS',
    STATE_MAKING_TUNNEL_A = 'STATE_MAKING_TUNNEL_A',
    STATE_MAKING_TUNNEL_B = 'STATE_MAKING_TUNNEL_B',
    STATE_CREATING_STREAM = 'STATE_CREATING_STREAM',
    STATE_FAILED = 'STATE_FAILED',
    STATE_SUCCESS = 'STATE_SUCCESS',
}

export interface CurrentActionState {
    status: StatusCurrentActionState;
    wallet_id: number;
}

export enum Commands {
    print_log = 'print_log',
    money_transfer_cancel = 'money_transfer_cancel',
    handle_deeplink_click = 'handle_deeplink_click',
    money_transfer = 'money_transfer',
    update_daemon_state = 'update_daemon_state',
    wallet_sync_progress = 'wallet_sync_progress',
    update_wallet_status = 'update_wallet_status',
    quit_requested = 'quit_requested',
    on_core_event = 'on_core_event',
    get_wallet_info = 'get_wallet_info',
    remove_custom_asset_id = 'remove_custom_asset_id',
    add_custom_asset_id = 'add_custom_asset_id',
    get_options = 'get_options',
    handle_current_action_state = 'handle_current_action_state',
    set_enable_tor = 'set_enable_tor',
    dispatch_async_call_result = 'dispatch_async_call_result',
    async_call = 'async_call',
    async_call_2a = 'async_call_2a',
    set_log_level = 'set_log_level',
    get_log_files_size = 'get_log_files_size',
    clear_log_files = 'clear_log_files',
    get_network_type = 'get_network_type',
    verify_assets_whitelist = 'verify_assets_whitelist',
    get_version = 'get_version',
    get_tx_pool_info = 'get_tx_pool_info',
    get_recent_transfers = 'get_recent_transfers',
    resync_wallet = 'resync_wallet',
    get_alias_coast = 'get_alias_coast',
    get_alias_info_by_address = 'get_alias_info_by_address',
    get_alias_info_by_name = 'get_alias_info_by_name',
    get_all_aliases = 'get_all_aliases',
    request_alias_update = 'request_alias_update',
    webkit_launched_script = 'webkit_launched_script',
    on_request_quit = 'on_request_quit',
    get_app_data = 'get_app_data',
    store_app_data = 'store_app_data',
    get_secure_app_data = 'get_secure_app_data',
    set_master_password = 'set_master_password',
    check_master_password = 'check_master_password',
    get_is_disabled_notifications = 'get_is_disabled_notifications',
    set_is_disabled_notifications = 'set_is_disabled_notifications',
    store_secure_app_data = 'store_secure_app_data',
    drop_secure_app_data = 'drop_secure_app_data',
    have_secure_app_data = 'have_secure_app_data',
    show_savefile_dialog = 'show_savefile_dialog',
    show_openfile_dialog = 'show_openfile_dialog',
    store_to_file = 'store_to_file',
    load_from_file = 'load_from_file',
    push_offer = 'push_offer',
    generate_wallet = 'generate_wallet',
    export_wallet_history = 'export_wallet_history',
    open_wallet = 'open_wallet',
    close_wallet = 'close_wallet',
    get_smart_wallet_info = 'get_smart_wallet_info',
    get_seed_phrase_info = 'get_seed_phrase_info',
    run_wallet = 'run_wallet',
    is_valid_restore_wallet_text = 'is_valid_restore_wallet_text',
    restore_wallet = 'restore_wallet',
    transfer = 'transfer',
    validate_address = 'validate_address',
    set_clipboard = 'set_clipboard',
    get_clipboard = 'get_clipboard',
    create_proposal = 'create_proposal',
    get_contracts = 'get_contracts',
    accept_proposal = 'accept_proposal',
    release_contract = 'release_contract',
    request_cancel_contract = 'request_cancel_contract',
    accept_cancel_contract = 'accept_cancel_contract',
    get_mining_history = 'get_mining_history',
    start_pos_mining = 'start_pos_mining',
    stop_pos_mining = 'stop_pos_mining',
    open_url_in_browser = 'open_url_in_browser',
    start_backend = 'start_backend',
    get_default_fee = 'get_default_fee',
    set_localization_strings = 'set_localization_strings',
    request_alias_registration = 'request_alias_registration',
    call_rpc = 'call_rpc',
    call_wallet_rpc = 'call_wallet_rpc',
    setup_jwt_wallet_rpc = 'setup_jwt_wallet_rpc',
    show_notification = 'show_notification',
    is_remnotenode_mode_preconfigured = 'is_remnotenode_mode_preconfigured',
}

@Injectable({
    providedIn: 'root',
})
export class BackendService {
    dispatchAsyncCallResult$ = new Subject<AsyncCommandResults>();

    handleCurrentActionState$ = new Subject<CurrentActionState>();

    backendObject: any;

    backendLoaded = false;

    constructor(
        private translate: TranslateService,
        private variablesService: VariablesService,
        private modalService: ModalService,
        private moneyToIntPipe: MoneyToIntPipe,
        private ngZone: NgZone
    ) {}

    static bigNumberParser(key, val): any {
        if (
            val?.constructor?.name === 'BigNumber' &&
            [
                'balance',
                'unlocked_balance',
                'amount',
                'fee',
                'b_fee',
                'to_pay',
                'a_pledge',
                'b_pledge',
                'coast',
                'a',
                'total',
                'unlocked',
                'current_supply',
                'total_max_supply',
            ].indexOf(key) === -1
        ) {
            return val.toNumber();
        }
        if (key === 'rcv' || key === 'spn') {
            for (let i = 0; i < val.length; i++) {
                val[i] = new BigNumber(val[i]);
            }
        }
        return val;
    }

    static Debug(type, message): void {
        switch (type) {
            case 0:
                console.error(message);
                break;
            case 1:
                console.warn(message);
                break;
            case 2:
                console.log(message);
                break;
            default:
                console.log(message);
                break;
        }
    }

    eventSubscribe(command: Commands, callback): void {
        if (command === Commands.on_core_event) {
            this.backendObject[command].connect(callback);
        } else {
            this.backendObject[command].connect((str) => {
                callback(JSONBigNumber.parse(str, BackendService.bigNumberParser));
            });
        }
    }

    initService(): Observable<string> {
        return new Observable((observer) => {
            if (!this.backendLoaded) {
                this.backendLoaded = true;
                (<any>window).QWebChannel((<any>window).qt.webChannelTransport, (channel) => {
                    this.backendObject = channel.objects.mediator_object;
                    observer.next('backendObject loaded');
                });
            } else {
                observer.error('backend not loaded');
                if (!this.backendObject) {
                    observer.error('backendObject not loaded');
                }
            }
        });
    }

    webkitLaunchedScript(): void {
        this.runCommand(Commands.webkit_launched_script);
    }

    quitRequest(): void {
        this.runCommand(Commands.on_request_quit);
    }

    getAppData(callback?: any): void {
        this.runCommand(Commands.get_app_data, {}, callback);
    }

    storeAppData(callback?: any): void {
        const { wallets } = this.variablesService;
        if (wallets.length > 0) {
            this.variablesService.settings.wallets = [];
            wallets.forEach((wallet) => {
                this.variablesService.settings.wallets.push({
                    name: wallet.name,
                    path: wallet.path,
                    settings: wallet.settings,
                });
            });

            this.variablesService.settings.localBlacklistsOfVerifiedAssetsByWallets = wallets.reduce(
                (acc, { address, localBlacklistVerifiedAssets$: { value: localBlacklistVerifiedAssets } }) => {
                    return { ...acc, [address]: localBlacklistVerifiedAssets };
                },
                {}
            );
        }
        this.runCommand(Commands.store_app_data, this.variablesService.settings, callback);
    }

    getSecureAppData(pass, callback): void {
        this.runCommand(Commands.get_secure_app_data, { ...pass, pass: this.encodePassword(pass.pass) }, callback);
    }

    setMasterPassword(pass, callback): void {
        this.runCommand(Commands.set_master_password, { ...pass, pass: this.encodePassword(pass.pass) }, callback);
    }

    checkMasterPassword(pass, callback): void {
        this.runCommand(Commands.check_master_password, { ...pass, pass: this.encodePassword(pass.pass) }, callback);
    }

    getIsDisabledNotifications(callback): void {
        const params = {};
        this.runCommand(Commands.get_is_disabled_notifications, params, callback);
    }

    setIsDisabledNotifications(state): void {
        this.runCommand(Commands.set_is_disabled_notifications, state);
    }

    storeSecureAppData(callback?): void {
        const wallets = [];
        const contacts = [];
        this.variablesService.wallets.forEach((wallet) => {
            wallets.push({
                name: wallet.name,
                pass: wallet.pass,
                path: wallet.path,
                staking: wallet.staking,
            });
        });
        this.variablesService.contacts.forEach((contact) => {
            contacts.push({
                name: contact.name,
                address: contact.address,
                notes: contact.notes,
            });
        });
        const data = { wallets: wallets, contacts: contacts };
        this.backendObject[Commands.store_secure_app_data](JSON.stringify(data), this.variablesService.appPass, (dataStore) => {
            this.backendCallback(dataStore, {}, callback, Commands.store_secure_app_data);
        });
    }

    printLog(msgOrObj: string | object): void {
        let msg: string;

        if (typeof msgOrObj === 'string') {
            msg = msgOrObj;
        } else {
            try {
                msg = JSON.stringify(msgOrObj);
            } catch (e) {
                msg = 'Error stringifying log object';
                console.error(e);
            }
        }

        this.runCommand(Commands.print_log, { msg, log_level: this.variablesService.settings.appLog ?? 0 });
    }

    dropSecureAppData(callback?): void {
        this.backendObject[Commands.drop_secure_app_data]((dataStore) => {
            this.backendCallback(dataStore, {}, callback, Commands.drop_secure_app_data);
        });
    }

    haveSecureAppData(callback): void {
        this.runCommand(Commands.have_secure_app_data, {}, callback);
    }

    saveFileDialog(caption, fileMask, default_path, callback): void {
        const dir = default_path ? default_path : '/';
        const params = {
            caption: caption,
            filemask: fileMask,
            default_dir: dir,
        };
        this.runCommand(Commands.show_savefile_dialog, params, callback);
    }

    openFileDialog(caption, filemask, default_path, callback): void {
        const default_dir = default_path ? default_path : '/';
        const params = {
            caption,
            filemask,
            default_dir,
        };
        this.runCommand(Commands.show_openfile_dialog, params, callback);
    }

    storeFile(path, buff): void {
        this.backendObject[Commands.store_to_file](path, buff);
    }

    loadFile(path, callback): void {
        this.runCommand(Commands.load_from_file, path, callback);
    }

    generateWallet(path, pass, callback): void {
        const params = {
            path: path,
            pass_base64: this.encodePassword(pass),
        };
        this.runCommand(Commands.generate_wallet, params, callback);
    }

    exportWalletHistory(json_string): void {
        this.runCommand(Commands.export_wallet_history, json_string);
    }

    openWallet(path, pass, txs_to_return, testEmpty, callback): void {
        const params = {
            path: path,
            pass_base64: this.encodePassword(pass),
            txs_to_return: txs_to_return,
        };
        params['testEmpty'] = !!testEmpty;
        this.runCommand(Commands.open_wallet, params, callback);
    }

    closeWallet(wallet_id, callback?): void {
        this.runCommand(Commands.close_wallet, { wallet_id: +wallet_id }, callback);
    }

    getSmartWalletInfo({ wallet_id, seed_password }, callback): void {
        this.runCommand(
            Commands.get_smart_wallet_info,
            { wallet_id: +wallet_id, seed_password_base64: this.encodePassword(seed_password) },
            callback
        );
    }

    getSeedPhraseInfo({ seed_phrase, seed_password }, callback): void {
        this.runCommand(Commands.get_seed_phrase_info, { seed_phrase, seed_password_base64: this.encodePassword(seed_password) }, callback);
    }

    runWallet(wallet_id, callback?): void {
        this.runCommand(Commands.run_wallet, { wallet_id: +wallet_id }, callback);
    }

    isValidRestoreWalletText({ seed_phrase, seed_password }, callback): void {
        this.runCommand(
            Commands.is_valid_restore_wallet_text,
            { seed_phrase, seed_password_base64: this.encodePassword(seed_password) },
            callback
        );
    }

    restoreWallet(path, pass, seed_phrase, seed_pass, callback): void {
        const params = {
            seed_phrase: seed_phrase,
            path: path,
            pass_base64: this.encodePassword(pass),
            seed_pass_base64: this.encodePassword(seed_pass),
        };
        this.runCommand(Commands.restore_wallet, params, callback);
    }

    sendMoney(params: TransferParams, callback: (job_id: number) => void): void {
        this.asyncCall(Commands.transfer, params, callback);
    }

    setupJwtWalletRpc(value: { zanoCompation: boolean; secret: string }, callback?: () => void): void {
        const { secret } = value;

        this.runCommand(Commands.setup_jwt_wallet_rpc, secret, () => {
            this.variablesService.settings.zanoCompanionForm = value;
            this.storeAppData();
            if (callback) {
                callback();
            }
        });
    }

    validateAddress(address, callback): void {
        this.runCommand(Commands.validate_address, address, callback);
    }

    setClipboard(str, callback?): void {
        this.runCommand(Commands.set_clipboard, str, callback);
    }

    getClipboard(callback): void {
        this.runCommand(Commands.get_clipboard, {}, callback);
    }

    createProposal(wallet_id, title, comment, a_addr, b_addr, to_pay, a_pledge, b_pledge, time, payment_id, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
            details: {
                t: title,
                c: comment,
                a_addr: a_addr,
                b_addr: b_addr,
                to_pay: this.moneyToIntPipe.transform(to_pay),
                a_pledge: this.moneyToIntPipe.transform(a_pledge),
                b_pledge: this.moneyToIntPipe.transform(b_pledge),
            },
            payment_id: payment_id,
            expiration_period: parseInt(time, 10) * 60 * 60,
            fee: this.variablesService.default_fee_big,
            b_fee: this.variablesService.default_fee_big,
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.create_proposal, params, callback);
    }

    getContracts(wallet_id, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.get_contracts, params, callback);
    }

    acceptProposal(wallet_id, contract_id, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
            contract_id: contract_id,
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.accept_proposal, params, callback);
    }

    releaseProposal(wallet_id, contract_id, release_type, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
            contract_id: contract_id,
            release_type: release_type, // "normal" or "burn"
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.release_contract, params, callback);
    }

    requestCancelContract(wallet_id, contract_id, time, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
            contract_id: contract_id,
            fee: this.variablesService.default_fee_big,
            expiration_period: parseInt(time, 10) * 60 * 60,
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.request_cancel_contract, params, callback);
    }

    acceptCancelContract(wallet_id, contract_id, callback): void {
        const params = {
            wallet_id: parseInt(wallet_id, 10),
            contract_id: contract_id,
        };
        BackendService.Debug(1, params);
        this.runCommand(Commands.accept_cancel_contract, params, callback);
    }

    getMiningHistory(wallet_id, callback): void {
        this.runCommand(Commands.get_mining_history, { wallet_id: parseInt(wallet_id, 10) }, callback);
    }

    startPosMining(wallet_id, callback?): void {
        this.runCommand(Commands.start_pos_mining, { wallet_id: parseInt(wallet_id, 10) }, callback);
    }

    stopPosMining(wallet_id, callback?): void {
        this.runCommand(Commands.stop_pos_mining, { wallet_id: parseInt(wallet_id, 10) }, callback);
    }

    openUrlInBrowser(url, callback?): void {
        this.runCommand(Commands.open_url_in_browser, url, callback);
    }

    start_backend(node, host, port, callback: (...args: unknown[]) => void = (): void => undefined): void {
        const params = {
            configure_for_remote_node: node,
            remote_node_host: host,
            remote_node_port: parseInt(port, 10),
        };
        this.runCommand(Commands.start_backend, params, callback);
    }

    getDefaultFee(callback): void {
        this.runCommand(Commands.get_default_fee, {}, callback);
    }

    setBackendLocalization(strings: string[], language_title: string, callback?): void {
        const params = {
            strings,
            language_title,
        };
        this.runCommand(Commands.set_localization_strings, params, callback);
    }

    registerAlias(wallet_id, alias, address, fee, comment, reward, callback): void {
        const params = {
            wallet_id: wallet_id,
            alias: {
                alias: alias,
                address: address,
                tracking_key: '',
                comment: comment,
            },
            fee: this.moneyToIntPipe.transform(fee),
            reward: this.moneyToIntPipe.transform(reward),
        };
        this.runCommand(Commands.request_alias_registration, params, callback);
    }

    updateAlias(wallet_id, alias: AliasInfo, fee, callback): void {
        const params = {
            wallet_id: wallet_id,
            alias: {
                alias: alias.alias.replace('@', ''),
                address: alias.address,
                tracking_key: '',
                comment: alias.comment,
            },
            fee: this.moneyToIntPipe.transform(fee),
        };
        this.runCommand(Commands.request_alias_update, params, callback);
    }

    getAliasInfoByName(value, callback): void {
        this.runCommand(Commands.get_alias_info_by_name, value, callback);
    }

    getAliasInfoByAddress(value, callback): void {
        this.runCommand(Commands.get_alias_info_by_address, value, callback);
    }

    getAliasCoast(alias, callback): void {
        this.runCommand(Commands.get_alias_coast, { v: alias }, callback);
    }

    resyncWallet(id): void {
        this.runCommand(Commands.resync_wallet, { wallet_id: id });
    }

    getRecentTransfers(id, offset, count, exclude_mining_txs, callback): void {
        const params = {
            wallet_id: id,
            offset: offset,
            count: count,
            exclude_mining_txs: exclude_mining_txs,
        };
        this.runCommand(Commands.get_recent_transfers, params, callback);
    }

    getPoolInfo(callback): void {
        this.runCommand(Commands.get_tx_pool_info, {}, callback);
    }

    getVersion(callback): void {
        this.runCommand(Commands.get_version, {}, (status, version, errorVersion) => {
            this.runCommand(Commands.get_network_type, {}, (status_network, type, errorType) => {
                callback(version, type, errorVersion ?? errorType);
            });
        });
    }

    verifyAssetsWhitelist(body: ArrayBuffer, signatureHex: string): Observable<boolean> {
        return new Observable<boolean>((observer) => {
            if (!this.backendObject?.[Commands.verify_assets_whitelist]) {
                observer.error(new Error('Asset whitelist signature verification is unavailable'));
                return;
            }

            let binaryBody = '';
            for (const byte of new Uint8Array(body)) {
                binaryBody += String.fromCharCode(byte);
            }

            this.backendObject[Commands.verify_assets_whitelist](btoa(binaryBody), signatureHex, (verified: boolean) => {
                this.ngZone.run(() => {
                    observer.next(verified);
                    observer.complete();
                });
            });
        });
    }

    isRemnoteNodeModePreconfigured(callback): void {
        this.runCommand(Commands.is_remnotenode_mode_preconfigured, {}, callback);
    }

    setLogLevel(level): void {
        this.runCommand(Commands.set_log_level, { v: level });
    }

    getLogFilesSize(): Observable<LogFilesSizeResponse> {
        return this.runLogFilesCommand<LogFilesSizeResponse>(Commands.get_log_files_size);
    }

    clearLogFiles(): Observable<LogFilesResponse> {
        return this.runLogFilesCommand<LogFilesResponse>(Commands.clear_log_files);
    }

    private runLogFilesCommand<T extends LogFilesResponse>(
        command: Commands.get_log_files_size | Commands.clear_log_files
    ): Observable<T> {
        return new Observable<T>((observer) => {
            if (!this.backendObject?.[Commands.async_call] || !this.backendObject?.[command]) {
                observer.error(new Error('Log files API is unavailable'));
                return;
            }

            let jobId: number | undefined;
            // A fast worker can finish before WebChannel returns its job ID.
            const earlyResults = new Map<number, T>();
            const subscription = this.dispatchAsyncCallResult$.subscribe(({ job_id, response }: AsyncCommandResults<T>) => {
                if (jobId === undefined) {
                    earlyResults.set(job_id, response);
                } else if (job_id === jobId) {
                    observer.next(response);
                    observer.complete();
                }
            });

            this.asyncCall(command, {}, (returnedJobId) => {
                if (observer.closed) {
                    return;
                }
                if (!Number.isSafeInteger(returnedJobId)) {
                    observer.error(new Error('Could not start log files operation'));
                    return;
                }

                jobId = returnedJobId;
                if (earlyResults.has(jobId)) {
                    observer.next(earlyResults.get(jobId));
                    observer.complete();
                }
                earlyResults.clear();
            });

            return () => subscription.unsubscribe();
        });
    }

    asyncCall(command: string, params: PramsObj, callback?: (job_id?: number) => void | any): void {
        this.runCommand(Commands.async_call, [command, params], (status, { job_id }: { job_id: number }) => {
            callback(job_id);
        });
    }

    asyncCall2a(command: string, wallet_id: number, params: PramsObj, callback?: (job_id?: number) => void | any): void {
        this.runCommand(
            Commands.async_call_2a,
            [command, wallet_id, params],
            (
                status,
                {
                    job_id,
                }: {
                    job_id: number;
                }
            ) => {
                callback(job_id);
            }
        );
    }

    dispatchAsyncCallResult(): void {
        this.backendObject[Commands.dispatch_async_call_result].connect((job_id: string, json_resp: string) => {
            const asyncCommandResults: AsyncCommandResults = {
                job_id: +job_id,
                response: JSON.parse(json_resp),
            };
            console.group(`----------- ${Commands.dispatch_async_call_result} -----------`);
            console.log(asyncCommandResults);
            console.groupEnd();
            this.ngZone.run(() => setTimeout(() => this.dispatchAsyncCallResult$.next(asyncCommandResults), 250));
        });
    }

    handleCurrentActionState(): void {
        this.backendObject[Commands.handle_current_action_state].connect((response: string) => {
            const currentActionState: CurrentActionState = JSON.parse(response);
            this.ngZone.run(() => this.handleCurrentActionState$.next(currentActionState));
        });
    }

    setEnableTor(value: boolean): void {
        this.runCommand(Commands.set_enable_tor, <{ v: boolean }>{
            v: value,
        });
    }

    show_notification(title: string, message: string, callback?: () => void): void {
        this.runCommand(Commands.show_notification, [title, message], callback);
    }

    getOptions(): any {
        this.runCommand(
            Commands.get_options,
            {},
            (
                status,
                {
                    disable_price_fetch,
                    use_debug_mode,
                    rpc_port,
                }: {
                    disable_price_fetch: boolean;
                    use_debug_mode: boolean;
                    rpc_port: number;
                }
            ) => {
                if (status && typeof disable_price_fetch === 'boolean') {
                    this.ngZone.run(() => this.variablesService.disable_price_fetch$.next(disable_price_fetch));
                }
                this.variablesService.use_debug_mode$.next(use_debug_mode);
                this.variablesService.rpc_port = rpc_port;
            }
        );
    }

    addCustomAssetId(
        params: ParamsAddCustomAssetId,
        callback: (
            status: boolean,
            response_data: ResponseAddCustomAssetId,
            res_error_code?: {
                error_code: 'FAILED' | string;
                response_data: {
                    asset_descriptor: Partial<AssetInfo>;
                    status: 'FAILED' | string;
                };
            }
        ) => void
    ): void {
        this.runCommand(Commands.add_custom_asset_id, params, callback);
    }

    removeCustomAssetId(
        params: ParamsRemoveCustomAssetId,
        callback?: (status: boolean, response_data: ResponseRemoveCustomAssetId) => void
    ): void {
        this.runCommand(Commands.remove_custom_asset_id, params, callback);
    }

    getWalletInfo(wallet_id, callback?: (status: boolean, response_data: WalletInfo) => void): void {
        this.runCommand(Commands.get_wallet_info, { wallet_id }, callback);
    }

    alias_lookup(params: AliasLookupParams, callback: AliasLookupCallback): void {
        this.call_rpc(
            {
                id: 0,
                jsonrpc: '2.0',
                method: 'alias_lookup',
                params,
            },
            callback
        );
    }

    splitIntegratedAddress(
        wallet_id: number,
        address: string,
        callback?: (status: boolean, response_data: ResponseCallRpc<ResultSplitIntegratedAddress>) => void
    ): void {
        const params: ParamsCallRpc = {
            jsonrpc: '2.0',
            id: 0,
            method: 'split_integrated_address',
            params: {
                integrated_address: address,
            },
        };
        this.call_wallet_rpc([wallet_id, params], callback);
    }

    storeWallet(wallet_id: number, callback?: (status: boolean, response_data: ResponseCallRpc<ResponseStoreWallet>) => void): void {
        const params: ParamsCallRpc = {
            jsonrpc: '2.0',
            id: 0,
            method: 'store',
            params: {},
        };
        this.call_wallet_rpc([wallet_id, params], callback);
    }

    // Use for call rpc-api https://docs.zano.org/docs/build/rpc-api
    call_rpc(params: Partial<ParamsCallRpc>, callback?: (status: boolean, response_data: any) => void): void {
        this.runCommand(Commands.call_rpc, params, callback);
    }

    getAssetInfo(asset_id: string): Observable<ResponseGetAssetInfo> {
        const params: Partial<ParamsCallRpc> = {
            id: 0,
            jsonrpc: '2.0',
            method: 'get_asset_info',
            params: {
                asset_id,
            },
        };

        return new Observable((observer) => {
            this.call_rpc(params, (status, response: ResponseGetAssetInfo) => {
                this.ngZone.run(() => {
                    observer.next(response);
                    observer.complete();
                });
            });
        });
    }

    getAssetsWhitelist(wallet_id: number): Observable<AssetsWhitelistGetResponseData> {
        const params: ParamsCallRpc = {
            jsonrpc: '2.0',
            id: 0,
            method: 'assets_whitelist_get',
            params: {},
        };

        return new Observable((observer) => {
            this.call_wallet_rpc([wallet_id, params], (status, response_data: AssetsWhitelistGetResponseData) => {
                this.ngZone.run(() => {
                    observer.next(response_data);
                    observer.complete();
                });
            });
        });
    }

    call_wallet_rpc(
        params: [wallet_id: number, params: Partial<ParamsCallRpc>],
        callback?: (status: boolean, response_data: any) => void
    ): void {
        this.runCommand(Commands.call_wallet_rpc, params, callback);
    }

    private informerRun(error: string, params, command: string): void {
        let error_translate = '';
        const errorCode = extractErrorCode(error);
        switch (errorCode) {
            case 'NOT_ENOUGH_MONEY':
                error_translate = 'ERRORS.NOT_ENOUGH_MONEY';
                // error_translate = 'ERRORS.NO_MONEY'; maybe that one?
                if (command === 'cancel_offer') {
                    error_translate = this.translate.instant('ERRORS.NO_MONEY_REMOVE_OFFER', {
                        fee: this.variablesService.default_fee,
                        currency: this.variablesService.defaultTicker,
                    });
                }
                break;
            case 'CORE_BUSY':
                error_translate = 'ERRORS.CORE_BUSY';
                break;
            case 'BUSY':
                error_translate = 'ERRORS.DAEMON_BUSY';
                break;
            case 'OVERFLOW':
                if (command !== 'get_all_aliases') {
                    error_translate = '';
                }
                break;
            case 'NOT_ENOUGH_OUTPUTS_FOR_MIXING':
                error_translate = 'ERRORS.NOT_ENOUGH_OUTPUTS_TO_MIX';
                break;
            case 'TX_IS_TOO_BIG':
                error_translate = 'ERRORS.TRANSACTION_IS_TO_BIG';
                break;
            case 'DISCONNECTED':
                error_translate = 'ERRORS.TRANSFER_ATTEMPT';
                break;
            case 'ACCESS_DENIED':
                error_translate = 'ERRORS.ACCESS_DENIED';
                break;
            case 'TX_REJECTED':
                // if (command === 'request_alias_registration') {
                // error_translate = 'INFORMER.ALIAS_IN_REGISTER';
                // } else {
                error_translate = 'ERRORS.TRANSACTION_ERROR';
                // }
                break;
            case 'INTERNAL_ERROR':
                error_translate = 'ERRORS.TRANSACTION_ERROR';
                break;
            case 'BAD_ARG':
                error_translate = 'ERRORS.BAD_ARG';
                break;
            case 'WALLET_WRONG_ID':
                error_translate = 'ERRORS.WALLET_WRONG_ID';
                break;
            case 'WALLET_WATCH_ONLY_NOT_SUPPORTED':
                error_translate = 'ERRORS.WALLET_WATCH_ONLY_NOT_SUPPORTED';
                break;
            // case 'WRONG_PASSWORD':
            // params = JSON.parse(params);
            // if (!params.testEmpty) {
            //   error_translate = 'ERRORS.WRONG_PASSWORD';
            // }
            // break;
            case 'FILE_RESTORED':
                if (command === 'open_wallet') {
                    error_translate = 'ERRORS.FILE_RESTORED';
                }
                break;
            case 'FILE_NOT_FOUND':
                if (command !== 'open_wallet' && command !== 'get_alias_info_by_name' && command !== 'get_alias_info_by_address') {
                    error_translate = this.translate.instant('ERRORS.FILE_NOT_FOUND');
                    params = JSON.parse(params);
                    if (params.path) {
                        error_translate += ': ' + params.path;
                    }
                }
                break;
            case 'NOT_FOUND':
                if (command !== 'open_wallet' && command !== 'get_alias_info_by_name' && command !== 'get_alias_info_by_address') {
                    error_translate = this.translate.instant('ERRORS.FILE_NOT_FOUND');
                    params = JSON.parse(params);
                    if (params.path) {
                        error_translate += ': ' + params.path;
                    }
                }
                break;
            case 'CANCELED':
            case '':
                break;
            case 'FAIL':
                if (
                    command === 'create_proposal' ||
                    command === 'accept_proposal' ||
                    command === 'release_contract' ||
                    command === 'request_cancel_contract' ||
                    command === 'accept_cancel_contract'
                ) {
                    error_translate = ' ';
                }
                break;
            case 'ALREADY_EXISTS':
                error_translate = 'ERRORS.FILE_EXIST';
                break;
            case 'FAILED':
                BackendService.Debug(0, `Error: (${error}) was triggered by command: ${command}`);
                break;
            default:
                error_translate = '';
        }
        if (error.indexOf('FAIL:failed to save file') > -1) {
            error_translate = 'ERRORS.FILE_NOT_SAVED';
        }
        if (error.indexOf('FAILED:failed to open binary wallet file for saving') > -1 && command === 'generate_wallet') {
            error_translate = '';
        }

        if (error_translate !== '') {
            this.modalService.prepareModal('error', error_translate);
        }
    }

    private commandDebug(command: Commands, params: Params, result: any): void {
        BackendService.Debug(2, '----------------- ' + command + ' -----------------');
        const debug = {
            _send_params: params,
            _result: result,
        };
        BackendService.Debug(2, debug);
        try {
            BackendService.Debug(2, JSONBigNumber.parse(result, BackendService.bigNumberParser));
        } catch (e) {
            BackendService.Debug(2, { response_data: result, error_code: 'OK' });
        }
    }

    private backendCallback(resultStr, params, callback, command: Commands): any {
        let Result = resultStr;
        if (command !== Commands.get_clipboard) {
            if (!resultStr || resultStr === '') {
                Result = {};
            } else {
                try {
                    Result = JSONBigNumber.parse(resultStr, BackendService.bigNumberParser);
                } catch (e) {
                    Result = { response_data: resultStr, error_code: 'OK' };
                }
            }
        } else {
            Result = {
                error_code: 'OK',
                response_data: Result,
            };
        }

        const core_busy = Result.error_code === 'CORE_BUSY';
        const Status = Result.error_code === 'OK' || Result.error_code === 'TRUE';

        if (!Status && Status !== undefined && Result.error_code !== undefined) {
            BackendService.Debug(1, 'API error for command: "' + command + '". Error code: ' + Result.error_code);
        }
        const data = typeof Result === 'object' && 'response_data' in Result ? Result.response_data : Result;

        let res_error_code = false;
        if (
            typeof Result === 'object' &&
            'error_code' in Result &&
            Result.error_code !== 'OK' &&
            Result.error_code !== 'TRUE' &&
            Result.error_code !== 'FALSE' &&
            Result.error_code !== 'WRAP'
        ) {
            if (core_busy) {
                setTimeout(() => {
                    // this is will avoid update data when user
                    // on other wallet after CORE_BUSY (blink of data)
                    if (command !== Commands.get_recent_transfers) {
                        this.runCommand(command, params, callback);
                    } else {
                        const current_wallet_id = this.variablesService.current_wallet.wallet_id;
                        if (current_wallet_id === params.wallet_id) {
                            this.runCommand(command, params, callback);
                        }
                    }
                }, 50);
            } else {
                this.informerRun(Result.error_code, params, command);
                res_error_code = Result.error_code;
            }
        }

        if (!core_busy) {
            if (typeof callback === 'function') {
                callback(Status, data, res_error_code);
            } else {
                return data;
            }
        }
    }

    private encodePassword(password: string): string {
        return btoa(String.fromCharCode(...new TextEncoder().encode(password)));
    }

    private runCommand(command: Commands, params?: Params, callback?): any {
        if (!this.backendObject) {
            return;
        }

        if (command === Commands.get_recent_transfers) {
            this.variablesService.get_recent_transfers = true;
        }

        const Action = this.backendObject[command];

        if (!Action) {
            BackendService.Debug(0, 'Run Command Error! Command "' + command + '" don\'t found in backendObject');
            return;
        }

        const type: ParamsType = getParamsType(params);
        params = params && convertorParams(params);

        if (type === ParamsType.array) {
            Action(...(params as string[]), (resultStr) => {
                this.commandDebug(command, params, resultStr);
                return this.backendCallback(resultStr, params, callback, command);
            });
            return;
        }

        if (command === Commands.get_recent_transfers) {
            this.variablesService.get_recent_transfers = false;
        }
        Action(params, (resultStr) => {
            this.commandDebug(command, params, resultStr);
            return this.backendCallback(resultStr, params, callback, command);
        });
    }
}
