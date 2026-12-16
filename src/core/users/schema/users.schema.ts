import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { Date, Document, Mixed } from "mongoose";
import * as mongoose from "mongoose";

export type UsersDocument = Users & Document;

@Schema({ collection: "users", timestamps: true })
export class Users {
    @Prop()
    username: string;

    @Prop()
    roleKey: string;

    @Prop()
    firstName: string;

    @Prop()
    lastName: string;

    @Prop()
    status: boolean;

    @Prop()
    token: string;

    @Prop({ type: mongoose.Schema.Types.Mixed })
    googleTokenInfo: Mixed;
}

export const UsersModel = SchemaFactory.createForClass(Users);
