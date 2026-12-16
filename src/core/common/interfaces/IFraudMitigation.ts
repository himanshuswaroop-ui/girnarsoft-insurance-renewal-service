import { IUnionEventData } from "src/core/pushNotification/interfaces/pushNotification.interface";

export interface IEventData {
    type: string;
    data: IUnionEventData & {
        userId: string;
        eventName: string;
    };
}
