export interface IEmailCommunicationInterface {
    template_name: string;
    template_variable: string;
    to: string;
    reference_type?: string;
    reference_id?: string;
    subject_variable?: string;
    cc?: string;
    attachment_path?: string;
    custom_attachment_name?: boolean;
}

export interface IEmailCommData {
    data: IEmailCommunicationInterface;
}
