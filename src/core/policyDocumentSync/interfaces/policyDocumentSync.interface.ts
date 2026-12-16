export interface IPolicyDocumentSyncEvent {
    lob: string;
    lmw_mongo_id: string;
    itms_ticket_id: number;
    doc_id: string;
    eligibleForLMS?: boolean;
    previous_insurer_id?: string | number;
}

export interface IPolicyDocumentSyncDoc extends IPolicyDocumentSyncEvent {
    _id?: string;
    s3_link?: string;
    s3_link_masked?: string;
    stage: number;
    retry: number;
    status: string;
    last_error?: string;
}
