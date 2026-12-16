import axios from "axios";
import { S3 } from "aws-sdk";
import fs from "fs";
import { Readable } from "stream";
import { Constants } from "src/config/constants/constants";

export class S3UtilityService {
    private readonly s3: S3;

    constructor() {
        this.s3 = new S3({
            // accessKeyId: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3AccessKey,
            // secretAccessKey: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3SecretKey,
            region: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3Region,
            signatureVersion: Constants.RENEWAL_NOTICE_S3_BUCKET_DATA.s3SignatureVersion,
        });
    }

    async downloadFileFromSignedUrl(signedUrl: string): Promise<Buffer> {
        try {
            const response = await axios.get(signedUrl, { responseType: "arraybuffer" });
            return response.data;
        } catch (error) {
            return Promise.reject(error);
        }
    }

    async getSignedUrl(
        s3UrlOrMeta: string | { key: any; bucketName?: any },
        expiry?: number,
        inline?: boolean, // optional flag to control behavior, if false downloads, true to view
    ): Promise<string> {
        try {
            const s3MetaData =
                typeof s3UrlOrMeta === "string" ? this.getSignedUrlInputObject(s3UrlOrMeta) : s3UrlOrMeta;

            const params: any = {
                Key: s3MetaData.key,
                Bucket: s3MetaData.bucketName,
                Expires: expiry || 86400,
            };

            //Only add this if you want to open inline (like in your PDF popup)
            if (inline) {
                params.ResponseContentType = "application/pdf";
                params.ResponseContentDisposition = "inline";
            }

            const url = await this.s3.getSignedUrlPromise("getObject", params);
            return url;
        } catch (error) {
            console.log("error generating signed url", error);
            return Promise.reject(error);
        }
    }

    async uploadToS3(
        s3MetaData: { key: any; bucketName?: any },
        policyDoc: string,
        fileName?: string,
    ): Promise<S3.ManagedUpload.SendData> {
        try {
            const fileStream = fs.createReadStream(policyDoc);
            const params = {
                ACL: "private",
                Bucket: s3MetaData.bucketName,
                Key: s3MetaData.key,
                Body: fileStream,
            };

            const s3Data = await this.s3.upload(params).promise();
            return s3Data;
        } catch (error) {
            console.error("Error uploading to S3:", error);
            return Promise.reject(error);
        }
    }

    async uploadBufferDataToS3(
        s3MetaData: { key: any; bucketName?: any },
        docData: Buffer,
    ): Promise<S3.ManagedUpload.SendData> {
        try {
            const params = {
                ACL: "private",
                Bucket: s3MetaData.bucketName,
                Key: s3MetaData.key,
                Body: docData,
            };

            const s3Data = await this.s3.upload(params).promise();
            return s3Data;
        } catch (error) {
            return Promise.reject(error);
        }
    }

    private getSignedUrlInputObject(s3UrlUnsigned: string) {
        const url = new URL(s3UrlUnsigned);
        const bucket = url.host.split(".")[0];
        const path = url.pathname.substring(1);

        return {
            key: path,
            bucketName: bucket,
        };
    }

    async uploadStreamToS3(
        s3MetaData: { key: any; bucketName?: any },
        documentStream: Readable,
        contentType?: string,
    ): Promise<S3.ManagedUpload.SendData> {
        try {
            const params: S3.PutObjectRequest = {
                ACL: "private",
                Bucket: s3MetaData.bucketName,
                Key: s3MetaData.key,
                Body: documentStream,
                ...(contentType && { ContentType: contentType }),
            };

            return this.s3.upload(params).promise();
        } catch (error) {
            return Promise.reject(error);
        }
    }
}
