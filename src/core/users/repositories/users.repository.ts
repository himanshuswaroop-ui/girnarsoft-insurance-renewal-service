import { Injectable } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { Users, UsersDocument } from "../schema/users.schema";
import { Model } from "mongoose";
import { IUsersDoc } from "../interfaces/IUsers";
import { ServiceError } from "src/decorators/service-error.decorator";

@Injectable()
export class UsersRepository {
    constructor(
        @InjectModel(Users.name)
        private UsersModel: Model<UsersDocument>,
    ) {}

    @ServiceError("USRP001", "User not found")
    async find<ConditionObj>(condition: ConditionObj) {
        condition = { ...condition };
        const user = await this.UsersModel.find(condition);
        if (user.length > 0) {
            return user;
        } else {
            throw new Error("User not found");
        }
    }

    @ServiceError("USRP002", "User creation failed")
    async create(user: IUsersDoc) {
        const createdLead = await this.UsersModel.create(user);
        return Promise.resolve(createdLead);
    }
}
