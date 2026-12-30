import { Component, inject, NgZone, OnDestroy, OnInit } from '@angular/core';
import { NonNullableFormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { BackendService } from '@api/services/backend.service';
import { VariablesService } from '@parts/services/variables.service';
import { hasOwnProperty } from '@parts/functions/has-own-property';
import { Subject } from 'rxjs';
import { filter, takeUntil } from 'rxjs/operators';
import { REG_EXP_PASSWORD, ZanoValidators } from '@parts/utils/zano-validators';
import { WalletsService } from '@parts/services/wallets.service';
import { MatDialog, MatDialogConfig } from '@angular/material/dialog';
import { ConfirmModalComponent, ConfirmModalData } from '@parts/modals/confirm-modal/confirm-modal.component';
import { NavigationService } from '@parts/services/back.service';
import { Wallet } from '@api/models/wallet.model';
import { createDefaultAppSettings } from '@parts/functions/create-default-app-settings';

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.scss'],
})
export class LoginComponent implements OnInit, OnDestroy {
    private readonly _fb = inject(NonNullableFormBuilder);

    submitLoading = false;

    resetLoading = false;

    masterPasswordSaveError = false;

    regMasterPassForm = this._fb.group(
        {
            password: this._fb.control('', [Validators.required, Validators.pattern(REG_EXP_PASSWORD)]),
            confirmation: this._fb.control(''),
        },
        {
            validators: [ZanoValidators.formMatch('password', 'confirmation')],
        }
    );

    loginForm = this._fb.group({
        password: this._fb.control(''),
    });

    type = 'reg';

    private readonly _destroy$ = new Subject<void>();

    constructor(
        public variablesService: VariablesService,
        public walletsService: WalletsService,
        private route: ActivatedRoute,
        private router: Router,
        private backend: BackendService,
        private ngZone: NgZone,
        private matDialog: MatDialog,
        private navigationService: NavigationService
    ) {}

    ngOnInit(): void {
        this.route.queryParams.pipe(takeUntil(this._destroy$)).subscribe({
            next: (params) => {
                if (params.type) {
                    this.type = params.type;
                }
            },
        });
    }

    ngOnDestroy(): void {
        this._destroy$.next();
        this._destroy$.complete();
    }

    onSubmitCreatePass(): void {
        if (this.submitLoading || this.regMasterPassForm.invalid) {
            return;
        }

        const newPassword = this.regMasterPassForm.controls.password.value;
        this.submitLoading = true;
        this.masterPasswordSaveError = false;
        this.backend.setMasterPassword({ pass: newPassword }, (status: boolean) => {
            this.ngZone.run(() => {
                if (!status) {
                    this.submitLoading = false;
                    this.masterPasswordSaveError = true;
                    return;
                }

                // Keep the session password aligned with the backend while the file write is pending or retried.
                this.variablesService.appPass = newPassword;
                this.backend.storeSecureAppData((saved: boolean) => {
                    this.ngZone.run(() => {
                        this.submitLoading = false;
                        this.masterPasswordSaveError = !saved;
                        if (!saved) {
                            return;
                        }

                        this.variablesService.appLogin = true;
                        this.variablesService.dataIsLoaded = true;
                        if (this.variablesService.settings.appLockTime) {
                            this.variablesService.startCountdown();
                        }
                        this.router.navigate(['/']);
                    });
                });
            });
        });
    }

    onSkipCreatePass(): void {
        if (this.type === 'reg' && (this.submitLoading || this.masterPasswordSaveError)) {
            return;
        }
        this.ngZone.run(() => {
            this.variablesService.appPass = '';
            this.variablesService.appLogin = true;
            this.router.navigate(['/']);
        });
    }

    resetJwtWalletRpc(callback?: () => void): void {
        this.backend.setupJwtWalletRpc({ secret: '', zanoCompation: false }, callback);
    }

    beforeDropSecureAppData(): void {
        const config: MatDialogConfig<ConfirmModalData> = {
            disableClose: true,
            data: {
                title: 'LOGIN.DIALOGS.CONFIRMATION.RESET.TITLE',
                message: 'LOGIN.DIALOGS.CONFIRMATION.RESET.MESSAGE',
                buttons: {
                    submit: {
                        text: 'LOGIN.DIALOGS.CONFIRMATION.RESET.SUBMIT_BUTTON',
                    },
                },
            },
        };
        this.matDialog
            .open(ConfirmModalComponent, config)
            .afterClosed()
            .pipe(filter(Boolean))
            .subscribe({
                next: () => {
                    this.dropSecureAppData();
                },
            });
    }

    reset(): void {
        this.beforeDropSecureAppData();
    }

    dropSecureAppData(): void {
        this.resetLoading = true;
        this.resetJwtWalletRpc(() => this._closeWalletsForReset());
    }

    private _closeWalletsForReset(): void {
        const walletIds = this.variablesService.wallets.map(({ wallet_id }) => wallet_id);
        this._closeWalletsSequentially(walletIds, 0, () => this._finalizeResetData());
    }

    private _closeWalletsSequentially(walletIds: number[], index: number, done: () => void): void {
        if (index >= walletIds.length) {
            done();
            return;
        }

        this.backend.closeWallet(walletIds[index], () => {
            this._closeWalletsSequentially(walletIds, index + 1, done);
        });
    }

    private _finalizeResetData(): void {
        this.variablesService.wallets = [];
        this.variablesService.setCurrentWallet(null);
        this.variablesService.contacts = [];
        this.variablesService.appPass = '';
        this.variablesService.appLogin = false;
        this.variablesService.dataIsLoaded = false;
        this.variablesService.sync_wallets = {};
        this.variablesService.after_sync_request = {};
        this.variablesService.applySettings(createDefaultAppSettings());

        this.backend.storeAppData(() => {
            this.backend.dropSecureAppData(() => {
                this.ngZone.run(() => {
                    this.resetLoading = false;
                    this.navigationService.resetHistoryToCurrent();
                    this.onSkipCreatePass();
                });
            });
        });
    }

    onSubmitAuthPass(): void {
        this.submitLoading = true;

        if (this.loginForm.valid) {
            const appPass = this.loginForm.get('password').value;
            if (this.variablesService.dataIsLoaded) {
                this.backend.checkMasterPassword({ pass: appPass }, (status) => {
                    if (status) {
                        this.variablesService.appPass = appPass;
                        this.variablesService.appLogin = true;
                        if (this.variablesService.settings.appLockTime) {
                            this.variablesService.startCountdown();
                        }
                        this.ngZone.run(() => {
                            this.submitLoading = false;
                            this.router.navigate(['/'], {
                                queryParams: { prevUrl: 'login' },
                            });
                        });
                    } else {
                        this.ngZone.run(() => {
                            this.submitLoading = false;
                            this.setAuthPassError({ wrong_password: true });
                        });
                    }
                });
            } else {
                this.getData(appPass);
            }
        } else {
            this.submitLoading = false;
        }
    }

    getData(appPass): void {
        this.backend.getSecureAppData({ pass: appPass }, (status, data) => {
            if (!data.error_code) {
                this.setAuthPassError(null);
                this.variablesService.appLogin = true;
                this.variablesService.dataIsLoaded = true;
                this.variablesService.appPass = appPass;
                if (this.variablesService.settings.appLockTime) {
                    this.variablesService.startCountdown();
                }
                const isEmptyObject = Object.keys(data).length === 0 && data.constructor === Object;

                if (this.variablesService.wallets.length > 0) {
                    this.ngZone.run(() => {
                        this.submitLoading = false;
                        this.router.navigate(['/wallet/']);
                    });
                    return;
                }
                if (hasOwnProperty(data, 'contracts')) {
                    if (Object.keys(data['contacts']).length !== 0) {
                        data['contacts'].map((contact) => {
                            this.variablesService.contacts.push(contact);
                        });
                    }
                }
                if (hasOwnProperty(data, 'wallets')) {
                    if (Object.keys(data['wallets']).length !== 0) {
                        this.getWalletData(data['wallets']);
                    } else {
                        this.ngZone.run(() => {
                            this.submitLoading = false;
                            this.router.navigate(['/']);
                        });
                    }
                }
                if (!hasOwnProperty(data, 'wallets') && !hasOwnProperty(data, 'contracts')) {
                    if (data.length !== 0 && !isEmptyObject) {
                        this.getWalletData(data);
                    } else {
                        this.ngZone.run(() => {
                            this.submitLoading = false;
                            this.router.navigate(['/']);
                        });
                    }
                }

                if (this.variablesService.settings.zanoCompanionForm.zanoCompation) {
                    this.backend.setupJwtWalletRpc(this.variablesService.settings.zanoCompanionForm);
                }
            }

            if (data.error_code === 'WRONG_PASSWORD') {
                this.ngZone.run(() => {
                    this.submitLoading = false;
                    this.setAuthPassError({ wrong_password: true });
                });
            }
        });
    }

    getWalletData(walletData): void {
        let openWallets = 0;
        let runWallets = 0;
        walletData.forEach((wallet, wallet_index) => {
            this.backend.openWallet(wallet.path, wallet.pass, this.variablesService.count, true, (open_status, open_data, open_error) => {
                if (open_status || open_error === 'FILE_RESTORED') {
                    openWallets++;
                    this.ngZone.run(() => {
                        const new_wallet = new Wallet(
                            open_data.wallet_id,
                            wallet.name,
                            wallet.pass,
                            open_data['wi'].path,
                            open_data['wi'].address,
                            open_data['wi'].balances,
                            open_data['wi'].unlocked_balance,
                            open_data['wi'].mined_total,
                            open_data['wi'].tracking_hey
                        );
                        if (wallet.staking) {
                            new_wallet.staking = true;
                            this.backend.startPosMining(new_wallet.wallet_id);
                        } else {
                            new_wallet.staking = false;
                        }
                        new_wallet.is_auditable = open_data['wi'].is_auditable;
                        new_wallet.is_watch_only = open_data['wi'].is_watch_only;
                        new_wallet.currentPage = 1;
                        new_wallet.exclude_mining_txs = false;
                        if (open_data.recent_history && open_data.recent_history.history) {
                            new_wallet.total_history_item = open_data.recent_history.total_history_items;
                            new_wallet.totalPages = Math.ceil(open_data.recent_history.total_history_items / this.variablesService.count);
                            new_wallet.totalPages > this.variablesService.maxPages
                                ? (new_wallet.pages = new Array(5).fill(1).map((value, index) => value + index))
                                : (new_wallet.pages = new Array(new_wallet.totalPages).fill(1).map((value, index) => value + index));
                            new_wallet.prepareHistory(open_data.recent_history.history);
                        } else {
                            new_wallet.total_history_item = 0;
                            new_wallet.pages = new Array(1).fill(1);
                            new_wallet.totalPages = 1;
                        }
                        this.walletsService.addWallet(new_wallet);
                        if (this.variablesService.wallets.length === 1) {
                            this.router.navigate(['/wallet/']);
                        }
                    });
                    this.backend.runWallet(open_data.wallet_id, (run_status) => {
                        if (run_status) {
                            runWallets++;
                        } else {
                            if (wallet_index === walletData.length - 1 && runWallets === 0) {
                                this.ngZone.run(() => {
                                    this.router.navigate(['/']);
                                });
                            }
                        }
                    });
                } else {
                    if (wallet_index === walletData.length - 1 && openWallets === 0) {
                        this.ngZone.run(() => {
                            this.router.navigate(['/']);
                        });
                    }
                }
            });
        });
        this.submitLoading = false;
    }

    private setAuthPassError(errors: ValidationErrors | null): void {
        this.loginForm.controls['password'].setErrors(errors);
    }
}
