import { CommonModule } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AsyncCommandResults, BackendService, ResponseAsyncTransfer } from '@api/services/backend.service';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { VariablesService } from '@parts/services/variables.service';
import { Subject } from 'rxjs';
import en from '../../../../../../../assets/i18n/en.json';
import { SendDetailsModalComponent } from './send-details-modal.component';

describe('SendDetailsModalComponent', () => {
    let fixture: ComponentFixture<SendDetailsModalComponent>;
    let results: Subject<AsyncCommandResults<ResponseAsyncTransfer>>;

    beforeEach(async () => {
        results = new Subject();
        await TestBed.configureTestingModule({
            declarations: [SendDetailsModalComponent],
            imports: [CommonModule, TranslateModule.forRoot()],
            providers: [
                { provide: BackendService, useValue: { dispatchAsyncCallResult$: results } },
                { provide: VariablesService, useValue: { current_wallet: { wallet_id: 1 }, settings: { appUseTor: false } } },
            ],
            schemas: [NO_ERRORS_SCHEMA],
        }).compileComponents();

        const translate = TestBed.inject(TranslateService);
        translate.setTranslation('en', en);
        translate.use('en');

        fixture = TestBed.createComponent(SendDetailsModalComponent);
        fixture.componentInstance.job_id = 1;
        fixture.detectChanges();
    });

    function showResult(error_code: string): void {
        results.next({
            job_id: 1,
            response: { error_code, response_data: { success: error_code === 'OK', tx_hash: '', tx_blob_size: 0 } },
        });
        fixture.detectChanges();
    }

    it('shows the translated reason in the status and transaction details', () => {
        const cases = [
            ['FAILED : WALLET_RPC_ERROR_CODE_GENERIC_TRANSFER_ERROR: TX_IS_TOO_BIG', en.ERRORS.TX_IS_TOO_BIG],
            ['FAILED : WALLET_RPC_ERROR_CODE_NOT_ENOUGH_MONEY: available: 0', en.SEND.ERROR_CODES.NOT_ENOUGH_MONEY],
            ['NOT_ENOUGH_MONEY', en.SEND.ERROR_CODES.NOT_ENOUGH_MONEY],
            ['BAD_ARG : details', en.ERRORS.BAD_ARG],
            ['FAILED:WALLET_RPC_ERROR_CODE_GENERIC_TRANSFER_ERROR: unexpected details', en.ERRORS.UNKNOWN],
            ['FAILED : WALLET_RPC_ERROR_CODE_UNKNOWN_ERROR', en.ERRORS.UNKNOWN],
            ['FAILED', en.ERRORS.UNKNOWN],
        ];

        for (const [error, message] of cases) {
            showResult(error);
            expect(fixture.nativeElement.querySelector('.status').textContent).withContext(error).toContain(message);
            expect(fixture.nativeElement.querySelector('#details-list').textContent).withContext(error).toContain(message);
        }
    });

    it('shows no error on success', () => {
        showResult('OK');
        expect(fixture.nativeElement.textContent).not.toContain(en.MODALS.ERROR + ':');
    });
});
