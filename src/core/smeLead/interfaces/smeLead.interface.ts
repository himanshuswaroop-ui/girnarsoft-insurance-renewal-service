export interface ISMELeadDoc {
    request_id: string;
    itms_ticket_id: number;
    source: string;
    sub_source: string;
    medium: string;
    businessType: string;
    // status: number;
    // subStatus: number;
    productId: number; // 11- fire, 13- workmen
    productType: string; // fire, marine
    policy_mode: string;
    channel_iam_id: string;
    customer_iam_id: string;
    sum_insured: number;
    policy_medium: string;
    start_date: string;
    end_date: string;
    booking_date: string;
    tenant_id: number;
    insurerId: string;
    middleware_lead_id: string;
    prev_premium_details: IPrevPremiumDetails;
    risk_type: number;
    insured_type: number;
    email: string; // encrypted
    mobile: string; // encrypted
    communicationDetails: ICommunicationDetails;
    addonId: string;
    proposerDetails: IProposerDetails;
    selectedQuotesResponse: ISelectedQuotesResponse;
    DocumentDetails: IDocumentDetails;
    prevPolicyDetails: IPrevPolicyDetails;
    productDetails: IFireProductDetails | IMarineProductDetails | IWorkmenCompProductDetails;
    retry?: number;
    stage?: number;
    status?: string;
    stageError?: string;
    _id?: string;
    lmw_mongo_id: string;
    lmw_response: any;
    renewalStatus?: any;
    pyp_start_date?: string;
    pyp_end_date?: string;
    renewalCommunication?: any;
}

export interface ISMEFireLead extends ISMELeadDoc {
    productDetails: IFireProductDetails;
}

export interface ISMEMarineLead extends ISMELeadDoc {
    productDetails: IMarineProductDetails;
}

export interface ISMEWorkmenCompLead extends ISMELeadDoc {
    productDetails: IWorkmenCompProductDetails;
}

export interface IDocumentDetails {
    entityName: string;
    entityId: string;
    docTypeSlug: string;
    docUrlId: string;
}

export interface ICommunicationDetails {
    address1: string;
    address2: string;
    cityId: string;
    stateId: string;
    pincode: number;
    entityid: string;
}

export interface IPrevPolicyDetails {
    proposal_no: string;
    policy_doc_id: string;
    booking_date: string;
    policy_issue_date: string;
    policyNumber: string;
}

export interface IPrevPremiumDetails {
    total_premium: number;
    final_premium: number;
    total_add_ons_premium: number;
}

export interface IFireProductDetails {
    businessDetails: IFireBusinessDetails;
    riskDetails: IFireRiskDetails;
    buildingDetails: IFireBuildingDetails;
}

export interface IFireBuildingDetails {
    ageOfBuilding: null;
    buildingType: null;
    isBasement: null;
    isAmc: null;
    waterBodyDistance: null;
    constructionType: null;
}

export interface IFireBusinessDetails {
    businessName: string;
    ownershipType: null;
    isMultipleLocations: number;
    occupancyTypeId: number;
}

export interface IFireRiskDetails {
    contentSi: null;
    buildingSi: null;
    othersSi: null;
    valuableCoverSi: null;
    finishedStockSi: null;
    stockInProgressSi: null;
    buildingBlockSi: null;
    stockSi: null;
    furnituresFixtureSi: null;
    plinthSi: null;
}

export interface IProposerDetails {
    firstName: string;
    lastName: string;
    salutation: string;
    dob: string;
    age: number;
    gender: string; // encrypted
    mobile: string; // encrypted
    email: string;
    isProposer: number;
}

export interface ISelectedQuotesResponse {
    insurerId: string;
    planId: number;
    sumInsured: number;
    planName: string;
    insurerName: string;
}

export interface IMarineProductDetails {
    cargoDetails: IMarineCargoDetails;
    businessDetails: IMarineBusinessDetails;
}

export interface IMarineBusinessDetails {
    businessName: string;
}

export interface IMarineCargoDetails {
    transitType: string;
    coverType: null;
    commodityType: string;
    currencyId: string;
    invoiceValue: string;
    transitStartDate: string;
    goodsPackingId: string;
    transitFromAddress: string;
    transitFromCountryId: string;
    modeOfTransport: string;
    invoiceNumber: string;
    cargoType: null;
}

export interface IWorkmenCompProductDetails {
    businessDetails: IWorkmenCompBusinessDetails;
    industryDetails: IWorkmenCompIndustryDetails;
}

export interface IWorkmenCompBusinessDetails {
    businessName: string;
    pincode: null;
}

export interface IWorkmenCompIndustryDetails {
    industryType: number;
    subIndustryType: number;
    typeOfWorker: string;
    numberOfWorkers: number;
    workerSalaryPerMonth: number;
}
