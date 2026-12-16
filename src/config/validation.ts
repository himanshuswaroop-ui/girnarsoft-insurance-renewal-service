import * as Joi from "joi";

export const validationSchema = Joi.object({
    NODE_ENV: Joi.string().valid("development", "staging", "uat", "test", "production").default("development"),
    PORT: Joi.number().default(3000),
});

export const validationOptions = {
    // allowUnknown: false,
};
