export interface IGetActionLinkPosQuery {
    lmwLeadId: string;
    vehicleType: string;
    bitlyUrl: string;
    reqMedium: string;
    prevNcb?: number;
    currentBucket?: string;
    pos_role_id?: number;
    channel_partner_type?: number;
    channel_partner_sub_type?: number;
}

export interface IGetActionLinkB2CQuery {
    lmwLeadId: string;
    vehicleType: string;
    bitlyUrl?: string;
    reqMedium?: string;
    prevNcb?: number;
}
