import FormData from "form-data";
import axios from "axios";
import { Constants } from "src/config/constants/constants";
interface FileData {
    buffer: Buffer;
    originalname: string;
}

const documentServiceUpload = async (filedata: FileData): Promise<any> => {
    const formData = new FormData();
    formData.append("document", filedata.buffer, { filename: filedata.originalname });
    formData.append("doc_owner_uuid", "owner");
    const headers = {
        Authorization: Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.AUTHORIZATION_TOKEN,
        "x-api-key": Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.X_API_KEY,
        "Cache-Control": "no-cache",
        "Content-Type": `multipart/form-data`,
        ...formData.getHeaders(),
        "Content-Length": formData.getLengthSync(),
    };
    const urls =
        Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.BASE_URL +
        Constants.THIRD_PARTY_SERVICE_URL.DOC_SERVICE.SERVICE.UPLOAD_DOC.URL;
    try {
        const result = await axios.post(urls, formData, { headers });
        return result.data.data.doc_id;
    } catch (error) {
        return error;
    }
};
export default documentServiceUpload;
