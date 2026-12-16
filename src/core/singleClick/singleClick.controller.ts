import { Controller, Get, Param, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { GetActionLinkPosParamDto, GetActionLinkPosQueryDto, GetActionLinkB2CueryDto } from "./dto/singleClick.dto";
import { SingleClickService } from "./services/singleClick.service";
import { Constants } from "src/config/constants/constants";

@Controller("/single-click/v1/")
export class SingleClickController {
    constructor(private readonly singleClickService: SingleClickService) {}

    @Get("action-link/:productType")
    @ApiTags()
    async getActionLink(@Query() query: GetActionLinkPosQueryDto, @Param() params: GetActionLinkPosParamDto) {
        try {
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                return await this.singleClickService.getPosMotorActionLink(query);
            }
        } catch (exception) {
            return Promise.reject(exception);
        }
    }

    @Get("b2c/action-link/:productType")
    @ApiTags()
    async getB2CActionLink(@Query() query: GetActionLinkB2CueryDto, @Param() params: GetActionLinkPosParamDto) {
        try {
            if (params.productType === Constants.PRODUCT_TYPE_MAPPING.motor) {
                return await this.singleClickService.getB2CMotorActionLink(query);
            }
        } catch (exception) {
            return Promise.reject(exception);
        }
    }
}
