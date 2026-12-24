import { DeeplinkResponse } from '@api/models/deeplink.model';
import { Wallet } from '@api/models/wallet.model';
import { BigNumber } from 'bignumber.js';

type SupportedSendKey = 'action' | 'address' | 'amount' | 'asset_id' | 'comment';

const SUPPORTED_PREFIX = 'zano:';
const SUPPORTED_SEND_KEYS = new Set<SupportedSendKey>(['address', 'amount', 'asset_id', 'comment']);
const NUMERIC_VALUE_REGEX = /^\d+(?:\.\d+)?$/;

const isNumericString = (value: string): boolean => NUMERIC_VALUE_REGEX.test(value);

export const parseDeeplinkString = (deeplink: string): DeeplinkResponse | null => {
    if (!deeplink.toLowerCase().startsWith(SUPPORTED_PREFIX)) {
        return null;
    }

    const payload = deeplink.slice(SUPPORTED_PREFIX.length).trim();
    if (!payload || payload.startsWith('//')) {
        return null;
    }

    const parsedDeeplink: DeeplinkResponse = {
        action: 'send',
        address: '',
        amount: '',
        asset_id: '',
    };

    const seenKeys = new Set<string>();
    const parts = payload.split('&').filter(Boolean);
    let parsedAction = '';

    for (const part of parts) {
        const separatorIndex = part.indexOf('=');
        if (separatorIndex < 0) {
            return null;
        }

        const rawKey = part.slice(0, separatorIndex).trim();
        const rawValue = part.slice(separatorIndex + 1);

        let normalizedKey: SupportedSendKey;
        let normalizedValue: string;
        try {
            normalizedKey = decodeURIComponent(rawKey).trim().toLowerCase() as SupportedSendKey;
            normalizedValue = decodeURIComponent(rawValue).replace(/'|"|”/g, '').trim();
        } catch {
            return null;
        }

        if (normalizedKey === 'action') {
            if (parsedAction) {
                return null;
            }
            parsedAction = normalizedValue.toLowerCase();
            continue;
        }

        if (!SUPPORTED_SEND_KEYS.has(normalizedKey) || seenKeys.has(normalizedKey)) {
            return null;
        }

        seenKeys.add(normalizedKey);
        parsedDeeplink[normalizedKey] = normalizedValue;
    }

    if (parsedAction !== 'send' || !parsedDeeplink.address || !parsedDeeplink.amount || !parsedDeeplink.asset_id) {
        return null;
    }

    if (!isNumericString(parsedDeeplink.amount)) {
        return null;
    }

    return parsedDeeplink;
};

export const getDeeplinkAmountError = (
    { amount, asset_id }: DeeplinkResponse,
    wallets: Wallet[]
): { amount: string; ticker: string; decimals: number; limit: number } | null => {
    const decimals = new BigNumber(amount).decimalPlaces();
    for (const wallet of wallets) {
        const asset = wallet.getBalanceByAssetId(asset_id)?.asset_info;
        if (asset && decimals > asset.decimal_point) {
            return { amount, ticker: asset.ticker, decimals, limit: asset.decimal_point };
        }
    }
    return null;
};
