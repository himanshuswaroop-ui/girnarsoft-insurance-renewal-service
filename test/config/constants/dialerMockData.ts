export const dialerUploadMockReqData = {
    file: {
        originalname: "test.xlsx",
        buffer: Buffer.from("some data"),
    } as Express.Multer.File,
    body: {
        lob: "motor",
        source: "b2b",
        customer_list_id: 123,
        dealer_list_id: 123,
    },
};

export const reqQuery = {
    lob: "motor",
    limit: 10,
    itmsTicketId: 1234,
};

export const dialerCustomerData = {
    itms_ticket_id: 123,
    gcd_code: "aba",
    customer_list_id: 123,
    doc_id: "1dsds",
    lob: "motor",
    first_name: "adasa",
    last_name: "asdasdas",
    status: "NEW",
    source: "b2b",
    dealer_id: 2123,
    stage: 0,
    phone_number: "9876543210",
    email: "test@example.com",
    dealer_list_id: 123,
    is_notified: false,
    file_doc_id: "212213",
    file_name: "dialer",
};

export const itmsLead = {
    mobile: "9876543210",
    emailId: "test@example.com",
    firstName: "John",
    lastName: "Doe",
};

export const decryptedData = {
    phone_number: "9876543210",
    email: "test@example.com",
};

export const formatDialerData = {
    phone_number: "9876543210",
    email: "test@example.com",
    first_name: "John",
    last_name: "Doe",
    vendor_lead_code: 1234,
    source_id: "b2b",
    list_id: 1234,
    postal_code: "+91",
    title: "",
    rank: "",
};

export const fileSchemaData = {
    list_id: 12345,
    doc_id: "abc",
    lob: "abc",
    is_notified: true,
    error: "abc",
    customer_list_id: 12345,
    dealer_list_id: 12345,
    file_name: "abc",
    notified_date: "abc",
};
