export interface ISMELeadLMWCommon {
    source: string;
    subSource: string;
    medium: string;
    productType: string; // 'fire' | 'marine';
    policyMode: string; // 'offline' | 'online';
    startDate?: string;
    endDate?: string;
    channelIamId?: string;
    creatorIamId?: string;
    planType: string;
    businessType?: string; // 'RENEW';
    proposerDetails: {
        salutation: string;
        firstName: string;
        lastName: string;
        dob: string;
        age: number;
        gender: string;
        mobile: string; // Encrypted Mobile
        email: string; // Encrypted Email
    };
    productDetails: any; // IProductFire | IProductMarine | IProductPersonalIndemnity | IProductWorkmenComp;
    insuredMembers: {
        salutation: string;
        firstName: string;
        lastName: string;
        dob: string;
        age: number;
        gender: string;
        relation: string;
        // disease?: string;
        // months?: number;
    }[];
    status: string;
    leadId: string;
    guid?: string;
    insurerId: number;
    maskedEmail: string; // Masked email
    maskedMobile: string; // Masked mobile
    communicationDetails: {
        addressLine1: string;
        addressLine2?: string;
        cityId: number;
        stateId: number;
        pincode: number;
        cityName: string;
        stateName: string;
    };
    subStatus: string;
    previousItmsTicketId: number;
    policyDetails: {
        proposalNumber: string;
        policyNumber: string;
    };
    selectedQuotesResponse: {
        planId: number;
        planType: string;
        insurerId: number;
        planName: string;
        sumInsured: number;
    };
    prevPolicyDetails: {
        sumInsured: number;
        planId: number;
        planType: string;
        planName: string;
        insurerId: number;
        insurerName: string;
        planSubName: string;
        proposalNumber: string;
        insurerProposalNumber: string;
        policyNumber: string;
        policyDocUrlId: string;
        bookingDate: string; // ISO Date
        policyStartDate: string; // ISO Date
        policyEndDate: string; // ISO Date
        itms_ticket_id: number;
        middleware_lead_id: string;
    };
}

export interface IProductFireLMW {
    riskType: number;
    sumInsured: number;
    businessDetails: {
        businessName: string;
        pincode: number;
        occupancyTypeId: string;
        ownershipType: string;
        addressLine1: string;
        addressLine2: string;
        cityId: number;
        stateId: number;
    };
    buildingDetails: {
        ageOfBuilding: number;
        wallConstructionType: string;
        floorConstructionType: string;
        roofConstructionType: string;
        isBasement: boolean;
        noOfFloors: number;
    };
    riskDetails: {
        rawMaterialSi: number;
        rawMaterialType: string;
        stockInProgressType: string;
        stockInProgressSi: number;
        finishedStockSi: number;
        finishedStockType: string;
        basementSi: number;
        buildingSi: number;
        boundaryWallSi: number;
        plantMachinerySi: number;
        furnituresFixturesSi: number;
        electronicInstallmentSi: number;
        othersSi: number;
        valuableContentSi: number;
        shopType: string;
        goodsType: string;
    };
    hypothecationDetails: {
        isHypothecated: string;
        hypothecationBank: string;
        bankAddress: string;
    };
    claimDetails: {
        isPreviouslyClaimed: boolean;
    };
}

export interface IProductMarineLMW {
    sumInsured: number;
    riskType: number;
    businessDetails: {
        businessName: string;
    };
    cargoDetails: {
        modeofTransport: string;
        transitType: string;
        commodityId: string;
        currencyId: string;
        invoiceValue: number;
        goodsPackingId: string;
        goodsDescription: string;
        startDate: string; // ISO Date
        conversionRate: string;
        invoiceDate: string; // ISO Date
        invoiceNumber: string;
        basisOfValuationId: number;
        cargoType: string;
        isNewCargoBrand: string;
        transitFrom: {
            addressLine1: string;
            countryId: number;
        };
        transitTo: {
            addressLine1: string;
            countryId: number;
        };
    };
}

export interface IProductWorkmenCompLMW {
    policyPeriod: number;
    industryDetails: {
        workerDetails: {
            workerType: string;
            noOfWorker: number | string;
            salaryPerWorker: number | string;
        }[];
        industryTypeId: number;
        workerCategoryId: number;
    }[];
    workersCount: number;
    industryId: number[];
    workerCategoryId: number[];
    sumInsured: number;
    startDate: string; // ISO Date
    endDate: string; // ISO Date
    businessDetails: {
        businessName: string;
    };
    claimDetails: {
        isPreviouslyClaimed: boolean;
    };
    addOns: {
        medicalExpense: boolean;
        coverValue: number;
        occupationalDisease: boolean;
    };
    riskAddressDetails: {
        addressLine1: string;
        addressLine2: string;
        cityId: number;
        stateId: number;
        pincode: number;
    };
}

export interface IProductPersonalIndemnityLMW {
    profession: string;
    sumInsured: number;
    startDate: string; // ISO Date
    endDate: string; // ISO Date
    specializationDetails: {
        specialization: string;
        registrationNo: string;
        yearOfRegistration: string;
        qualification: string;
        licenseYear: string;
        noOfPracticeYears: string;
    };
    claimDetails: {
        isPreviouslyClaimed: boolean;
    };
    buyingFirstTime: string;
    businessDetails: {
        businessName: string;
        cityId: number;
        stateId: number;
        pincode: number;
        addressLine1: string;
    };
}
