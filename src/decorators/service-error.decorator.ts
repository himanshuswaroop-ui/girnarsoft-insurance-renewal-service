import { HttpException } from "@nestjs/common";
import { ResponseFormatter } from "../lib/responseFormatter.lib";

export function ServiceError(code: string, displayMessage: string): MethodDecorator {
    return (_, __, descriptor: PropertyDescriptor) => {
        const original = descriptor.value;

        descriptor.value = async function (...args: any[]) {
            try {
                return await original.apply(this, args);
            } catch (error) {
                // Already formatted
                if (error && typeof error === "object" && "code" in error && "message" in error) {
                    throw error;
                }

                // ✅ If user throws plain string → treat it as message
                if (typeof error === "string") {
                    throw ResponseFormatter.getFormattedError(
                        code,
                        error, // 👈 priority message
                        error,
                        displayMessage,
                    );
                }

                // ✅ Nest HttpException → extract real message
                if (error instanceof HttpException) {
                    const response: any = error.getResponse();

                    throw ResponseFormatter.getFormattedError(
                        code,
                        response?.message || response?.error_description || error.message,
                        response,
                        displayMessage,
                    );
                }

                // ✅ Build safe error object
                let errorDetails: any = error;

                if (error instanceof Error) {
                    errorDetails = {
                        name: error.name,
                        message: error.message,
                        stack: error.stack,

                        // ✅ Spread extra enumerable fields safely
                        ...(Object.keys(error).length ? { ...error } : {}),
                    };
                }

                // ✅ Safe stringify (prevents circular crash)
                let safeDetail: string;
                try {
                    safeDetail = JSON.stringify(errorDetails);
                } catch {
                    safeDetail = JSON.stringify({
                        message: "Non-serializable error",
                        raw: String(error),
                    });
                }

                // ✅ Throw formatted error
                throw ResponseFormatter.getFormattedError(code, displayMessage, safeDetail, displayMessage);
            }
        };

        return descriptor;
    };
}
