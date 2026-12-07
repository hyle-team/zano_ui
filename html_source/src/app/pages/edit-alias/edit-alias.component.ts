import { Component, NgZone, OnInit } from '@angular/core';
import { FormControl } from '@angular/forms';
import { Router } from '@angular/router';
import { BackendService } from '@api/services/backend.service';
import { VariablesService } from '@parts/services/variables.service';
import { ModalService } from '@parts/services/modal.service';
import { Wallet } from '@api/models/wallet.model';
import { BigNumber } from 'bignumber.js';
import { BreadcrumbItems } from '@parts/components/breadcrumbs/breadcrumbs.models';
import { AliasInfo } from '@api/models/alias.model';
import { ZanoValidators } from '@parts/utils/zano-validators';

@Component({
    selector: 'app-edit-alias',
    templateUrl: './edit-alias.component.html',
    styles: [
        `
            :host {
                width: 100%;
                height: 100%;
                overflow: hidden;
            }
        `,
    ],
})
export class EditAliasComponent implements OnInit {
    wallet: Wallet;

    alias_info: AliasInfo;

    breadcrumbItems: BreadcrumbItems = [
        {
            routerLink: '/wallet/history',
            title: this.variablesService.current_wallet.name,
        },
        {
            title: 'BREADCRUMBS.EDIT_ALIAS',
        },
    ];

    readonly comment = new FormControl('', { nonNullable: true, validators: ZanoValidators.aliasComment });

    notEnoughMoney: boolean;

    requestProcessing = false;

    historyState: { alias_info?: AliasInfo; navigationId?: number };

    constructor(
        public variablesService: VariablesService,
        private router: Router,
        private backend: BackendService,
        private modalService: ModalService,
        private ngZone: NgZone
    ) {
        this.historyState = history.state || {};
    }

    ngOnInit(): void {
        this.wallet = this.variablesService.current_wallet;
        const alias = this.historyState.alias_info ?? this.wallet.alias_info;
        this.alias_info = { ...alias, comment: alias?.comment ?? '' };
        this.comment.setValue(this.alias_info.comment);
        const balance = new BigNumber(this.wallet.getBalanceByTicker('ZANO')?.unlocked || 0);
        this.notEnoughMoney = balance.isLessThan(this.variablesService.default_fee_big);
    }

    updateAlias(): void {
        if (this.requestProcessing || this.notEnoughMoney || this.alias_info.comment === this.comment.value || this.comment.invalid) {
            return;
        }
        this.requestProcessing = true;
        const alias = { ...this.alias_info, comment: this.comment.value };
        this.backend.updateAlias(this.wallet.wallet_id, alias, this.variablesService.default_fee, (status) => {
            if (status) {
                this.modalService.prepareModal('success', '');
                this.wallet.alias_info['comment'] = alias.comment;
                this.ngZone.run(() => {
                    this.router.navigate(['/wallet/']);
                });
            }
            this.requestProcessing = false;
        });
    }
}
