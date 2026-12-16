export interface IDealerDetailsV3Request {
    gcd_code?: string;
    dealer_id?: string;
    iam_uuid?: string;
    getAgentMapping?: boolean;
}

export type IDealerDetailsV3RequestWithEither =
    | { gcd_code: string; dealer_id?: never; iam_uuid?: never; getAgentMapping?: boolean }
    | { dealer_id: string; gcd_code?: never; iam_uuid?: never; getAgentMapping?: boolean }
    | { iam_uuid: string; gcd_code?: never; dealer_id?: never; getAgentMapping?: boolean };
