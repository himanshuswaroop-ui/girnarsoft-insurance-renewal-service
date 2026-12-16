import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { MessageConstants } from "src/config/constants/message.constants";
import DocumentAPIService from "src/core/common/services/documentService.service";
import { ServiceError } from "src/decorators/service-error.decorator";
import { S3UtilityService } from "src/lib/awsUtility.lib";
import { IPolicyDocumentSyncEvent } from "../interfaces/policyDocumentSync.interface";

@Injectable()
export class PolicyDocumentProcessingService {
    constructor(
        private readonly documentService: DocumentAPIService,
        private readonly s3UtilityService: S3UtilityService,
    ) {}

    @ServiceError("PDPS001", MessageConstants.POLICY_DOCUMENT_SYNC.S3_UPLOAD_FAILED)
    async uploadDocumentToS3(event: IPolicyDocumentSyncEvent): Promise<string> {
        const isDocumentServiceUrl = this.isDocumentServiceUrl(event.doc_id);
        const document = isDocumentServiceUrl
            ? await this.documentService.getDocumentStreamFromDocumentServiceUrl(
                  Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
                  event.doc_id,
                  event.lmw_mongo_id,
              )
            : await this.getDocumentStreamUsingDocId(event);
        const extension = document.extension || "pdf";
        const key = `${Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLParentFolder}/${event.lob}_policy_doc_${event.lmw_mongo_id}.${extension}`;
        const uploadResponse = await this.s3UtilityService.uploadStreamToS3(
            {
                bucketName: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3GIBPLBucket,
                key,
            },
            document.documentStream,
            document.contentType,
        );
        if (!uploadResponse?.Location) {
            throw new Error(`Policy document S3 upload failed for LMW lead ${event.lmw_mongo_id}`);
        }
        return uploadResponse.Location;
    }

    private async getDocumentStreamUsingDocId(event: IPolicyDocumentSyncEvent) {
        const accessKeys = await this.documentService.getDocumentIdsAccessToken(
            Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
            event.doc_id,
            event.lmw_mongo_id,
        );
        if (!accessKeys?.[0]) {
            throw new Error(`Document access key was not generated for docId ${event.doc_id}`);
        }

        return this.documentService.getDocumentStreamFromDocumentService(
            Constants.MODULE_NAMES.POLICY_DOCUMENT_SYNC,
            accessKeys[0],
            event.lmw_mongo_id,
        );
    }

    private isDocumentServiceUrl(docId: string): boolean {
        try {
            const hostname = new URL(docId).hostname.toLowerCase();
            return hostname.includes("documents") && hostname.endsWith(".insurancedekho.com");
        } catch (error) {
            return false;
        }
    }
}
