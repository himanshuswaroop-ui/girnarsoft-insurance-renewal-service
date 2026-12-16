import { IsEmail, IsNotEmpty, MinLength } from "class-validator";

export class HelloDto {
    @IsEmail({})
    email: string;

    @IsNotEmpty({ message: "Password can not be blank" })
    password: string;
}
