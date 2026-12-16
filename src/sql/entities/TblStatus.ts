import { Column, Entity } from "typeorm";

@Entity("tbl_state", { schema: "itms_staging" })
export class TblState {
    @Column("int", { primary: true, name: "id" })
    id: number;

    @Column("int", { name: "country_id" })
    countryId: number;

    @Column("varchar", { name: "name", length: 100 })
    name: string;

    @Column("tinyint", { name: "status", nullable: true })
    status: number | null;

    @Column("datetime", { name: "date_added", nullable: true })
    dateAdded: Date | null;

    @Column("datetime", { name: "date_updated" })
    dateUpdated: Date;
}
