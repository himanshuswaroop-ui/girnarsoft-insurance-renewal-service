import * as xlsx from "xlsx";
import * as fs from "fs-extra";
import { MessageConstants } from "src/config/constants/message.constants";
import { ResponseFormatter } from "./responseFormatter.lib";
import { ValidationUtility } from "./validationUtility.lib";
import { Injectable } from "@nestjs/common";
import { Constants } from "src/config/constants/constants";
import { parse } from "json2csv";

@Injectable()
export class FileWriterUtilityService {
    public static async generateCsv(
        csvData: any,
        folderPath: string = Constants.DOWNLOAD_PATH,
        fileName: string,
        options: any = {},
    ) {
        try {
            const newWB = xlsx.utils.book_new();
            await fs.ensureDir(folderPath);
            if (csvData && Object.keys(csvData).length > 0) {
                const mergeInSheets = !ValidationUtility.isEmpty(options.mergeInSheets) ? options.mergeInSheets : [];
                let sheetCount = 0;
                for (const key in csvData) {
                    if (Object.prototype.hasOwnProperty.call(csvData, key)) {
                        sheetCount++;
                        // If csvData[key] is object of Object then merge Objects data in One Sheet
                        if (!Array.isArray(csvData[key]) && !ValidationUtility.isEmpty(Object.keys(csvData[key]))) {
                            const originCellAlpha: string = !ValidationUtility.isEmpty(options.originCellAlpha)
                                ? options.originCellAlpha
                                : "A";
                            const originCellNo: string = !ValidationUtility.isEmpty(options.originCellNo)
                                ? options.originCellNo
                                : "1";
                            const csvTables = csvData[key];
                            const skipRows = !ValidationUtility.isEmpty(options.skipRows) ? options.skipRows : 1;
                            let rowNumber = originCellNo;
                            const skipHeader = !ValidationUtility.isEmpty(options.skipHeader)
                                ? options.skipHeader
                                : false;
                            const mergeCell = !ValidationUtility.isEmpty(options.merge) ? options.merge : "";
                            let wS: any = {};
                            const tempOption: string = originCellAlpha + originCellNo;
                            for (const table in csvTables) {
                                if (Object.prototype.hasOwnProperty.call(csvTables, table)) {
                                    if (Object.keys(csvTables)[0] === table) {
                                        wS = await xlsx.utils.json_to_sheet(
                                            csvTables[table],
                                            // { skipHeader, origin: tempOption });
                                            { skipHeader },
                                        );
                                        if (
                                            !ValidationUtility.isEmpty(mergeCell) &&
                                            mergeInSheets.includes(sheetCount)
                                        ) {
                                            wS["!merges"].push(mergeCell);
                                        }
                                    } else {
                                        // Append table to same excel sheet
                                        wS = await xlsx.utils.sheet_add_json(wS, csvTables[table], {
                                            skipHeader,
                                            origin: originCellAlpha + rowNumber,
                                        });
                                    }
                                    rowNumber = rowNumber + (csvTables[table].length + 1);
                                    rowNumber = rowNumber + skipRows; // space between tables
                                }
                            }
                            await xlsx.utils.book_append_sheet(newWB, wS, key);
                        } else {
                            // let wS1;
                            const skipHeader = !ValidationUtility.isEmpty(options.skipHeader)
                                ? options.skipHeader
                                : false;
                            const customHeader = !ValidationUtility.isEmpty(options.customArrayHeader)
                                ? options.customArrayHeader
                                : "";
                            const mergeCell = !ValidationUtility.isEmpty(options.merge) ? options.merge : "";
                            const wS1 = await xlsx.utils.json_to_sheet(csvData[key], { skipHeader });
                            if (!ValidationUtility.isEmpty(mergeCell) && mergeInSheets.includes(sheetCount)) {
                                if (!wS1["!merges"]) {
                                    wS1["!merges"] = [];
                                }
                                if (!Array.isArray(mergeCell)) {
                                    wS1["!merges"].push(mergeCell);
                                } else {
                                    wS1["!merges"] = mergeCell;
                                }
                            }
                            await xlsx.utils.book_append_sheet(newWB, wS1, key);
                        }
                    }
                }
                await xlsx.writeFile(newWB, `${folderPath}${fileName}`);
                const path = `${folderPath}${fileName}`;
                return Promise.resolve(path);
            } else {
                return Promise.resolve("");
            }
        } catch (err) {
            console.error("FileWriterUtilityService ~ generateCsv ~ err:");
            console.error(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(ResponseFormatter.getFormattedError("CSVS001", MessageConstants.INTERNAL_ERROR));
        }
    }

    public static async prepareCsvFromJson(csvData: any[]) {
        try {
            const fields = Object.keys(csvData[0]);

            const opts = { fields };

            const csv = parse(csvData, opts);

            const buffer = Buffer.from(csv, "utf-8");
            return buffer;
        } catch (err) {
            return Promise.reject(
                ResponseFormatter.getFormattedError("RNRS007", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }

    public static async generateXlsxFileAndReturnBuffer(jsonData: any[]): Promise<Buffer> {
        try {
            const objectDataArray = jsonData.map((doc) => {
                // const plainObject = doc.toObject();
                const plainObject = doc;

                // Stringify any object field, including nested ones
                for (const key in plainObject) {
                    if (typeof plainObject[key] === "object" && plainObject[key] !== null) {
                        // Convert the entire nested object into a JSON string
                        plainObject[key] = JSON.stringify(plainObject[key]);
                    }
                }
                return plainObject;
            });
            const ws = xlsx.utils.json_to_sheet(objectDataArray);
            const wb = xlsx.utils.book_new();
            xlsx.utils.book_append_sheet(wb, ws, "Communication Failure Dump");

            const fileBuffer = await xlsx.write(wb, { type: "buffer", bookType: "xlsx" });
            return fileBuffer;
        } catch (err) {
            console.log(err);
            if (err.code && err.message) {
                return Promise.reject(err);
            }
            return Promise.reject(
                ResponseFormatter.getFormattedError("CSVS002", MessageConstants.INTERNAL_ERROR, JSON.stringify(err)),
            );
        }
    }
}
