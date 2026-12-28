import { BackendService, Commands } from './backend.service';

describe('BackendService password transport', () => {
    let service: BackendService;
    let callback: jasmine.Spy;

    const path = 'test-wallet';
    const seedPhrase = 'test seed phrase';
    const cases = [
        { name: 'a literal backslash', password: 'pa\\x41ss', encoded: 'cGFceDQxc3M=' },
        { name: 'Unicode', password: '\u00e8\u{1f600}', encoded: 'w6jwn5iA' },
        { name: 'a password that looks like Base64', password: 'MTIzNDU2', encoded: 'TVRJek5EVTI=' },
        { name: 'empty password', password: '', encoded: '' },
    ];

    beforeEach(() => {
        service = new BackendService(null, null, null, null, null);
        callback = jasmine.createSpy('callback');
    });

    function expectRequest(command: Commands, expected: object, invoke: () => void): void {
        const action = jasmine.createSpy(command);
        service.backendObject = { [command]: action };

        invoke();

        expect(action).toHaveBeenCalledTimes(1);
        expect(action).toHaveBeenCalledWith(jasmine.any(String), jasmine.any(Function));
        expect(JSON.parse(action.calls.mostRecent().args[0])).toEqual(expected);
    }

    for (const { name, password, encoded } of cases) {
        it(`preserves ${name} when opening and generating wallets`, () => {
            expectRequest(Commands.open_wallet, { path, pass_base64: encoded, txs_to_return: 20, testEmpty: true }, () => {
                service.openWallet(path, password, 20, true, callback);
            });
            expectRequest(Commands.generate_wallet, { path, pass_base64: encoded }, () => {
                service.generateWallet(path, password, callback);
            });
        });

        it(`preserves ${name} across master password requests`, () => {
            const params = { pass: password };
            expectRequest(Commands.get_secure_app_data, { pass: encoded }, () => {
                service.getSecureAppData(params, callback);
            });
            expectRequest(Commands.set_master_password, { pass: encoded }, () => {
                service.setMasterPassword(params, callback);
            });
            expectRequest(Commands.check_master_password, { pass: encoded }, () => {
                service.checkMasterPassword(params, callback);
            });
            expect(params).toEqual({ pass: password });
        });

        it(`preserves ${name} across seed phrase requests`, () => {
            const walletParams = { wallet_id: 7, seed_password: password };
            const seedParams = { seed_phrase: seedPhrase, seed_password: password };
            expectRequest(Commands.get_smart_wallet_info, { wallet_id: 7, seed_password_base64: encoded }, () => {
                service.getSmartWalletInfo(walletParams, callback);
            });
            expectRequest(Commands.get_seed_phrase_info, { seed_phrase: seedPhrase, seed_password_base64: encoded }, () => {
                service.getSeedPhraseInfo(seedParams, callback);
            });
            expectRequest(Commands.is_valid_restore_wallet_text, { seed_phrase: seedPhrase, seed_password_base64: encoded }, () => {
                service.isValidRestoreWalletText(seedParams, callback);
            });
            expect(walletParams).toEqual({ wallet_id: 7, seed_password: password });
            expect(seedParams).toEqual({ seed_phrase: seedPhrase, seed_password: password });
        });

        it(`preserves ${name} when restoring a wallet with no seed password`, () => {
            expectRequest(Commands.restore_wallet, { path, pass_base64: encoded, seed_phrase: seedPhrase, seed_pass_base64: '' }, () => {
                service.restoreWallet(path, password, seedPhrase, '', callback);
            });
        });
    }

    it('encodes the wallet password and seed password independently when restoring a wallet', () => {
        expectRequest(
            Commands.restore_wallet,
            { path, pass_base64: cases[0].encoded, seed_phrase: seedPhrase, seed_pass_base64: cases[1].encoded },
            () => service.restoreWallet(path, cases[0].password, seedPhrase, cases[1].password, callback)
        );
    });
});
