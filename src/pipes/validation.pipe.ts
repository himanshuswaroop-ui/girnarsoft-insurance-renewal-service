import { ArgumentMetadata, BadRequestException, Injectable, PipeTransform } from "@nestjs/common";
import { validate } from "class-validator";
import { plainToClass } from "class-transformer";

@Injectable()
export class ValidationPipe implements PipeTransform<any> {
    async transform(value: any, { metatype }: ArgumentMetadata) {
        if (!metatype || !this.toValidate(metatype)) {
            return value;
        }
        const object = plainToClass(metatype, value);
        const errors = await validate(object);
        // console.log(errors);
        if (errors.length > 0) {
            // console.log(this.buildError(errors));
            throw new BadRequestException(this.buildError(errors));
        }
        return value;
    }

    /* tslint:disable-next-line */
    private toValidate(metatype: new (...args: any[]) => any): boolean {
        /* tslint:disable-next-line */
        const types: (new (...args: any[]) => any)[] = [String, Boolean, Number, Array, Object];
        return !types.includes(metatype);
    }

    private buildError(errors: any[]) {
        return errors
            .map((error) => {
                for (const key in error.constraints) {
                    if (error.constraints[key]) {
                        return error.constraints[key];
                    }
                }
            })
            .join(", ");
    }
}
