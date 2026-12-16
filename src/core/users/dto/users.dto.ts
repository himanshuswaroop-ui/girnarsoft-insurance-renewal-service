import { IsNotEmpty, IsString } from "class-validator";

export class UsersDto {
    @IsString()
    token: string;

    @IsString()
    @IsNotEmpty()
    provider: string;
}
