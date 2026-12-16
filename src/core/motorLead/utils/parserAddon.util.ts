import { Constants } from "src/config/constants/constants";

const addonMapping: Record<string, string> = Constants.PARSER_TO_QUOTE_PAYLOAD_ADDON_MAPPING;

const toObject = (value: unknown): Record<string, unknown> =>
    value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

const isDetectedAddon = (value: unknown): boolean => {
    if (value === null || value === undefined || value === false) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return true;
};

export const getQuotePayloadAddons = (parserData: Record<string, unknown>): string[] => {
    const quotePayloadAddons = new Set<string>();
    const parsedAddonGroups = [toObject(parserData?.od_addons), toObject(parserData?.tp_addons)];

    parsedAddonGroups.forEach((parsedAddons) => {
        Object.entries(parsedAddons).forEach(([parserKey, parserValue]) => {
            if (!isDetectedAddon(parserValue)) return;
            const quotePayloadKey = addonMapping[parserKey];
            if (quotePayloadKey) {
                quotePayloadAddons.add(quotePayloadKey);
            }
        });
    });

    return Array.from(quotePayloadAddons);
};
