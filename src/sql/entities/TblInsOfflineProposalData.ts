import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Index("tbl_ins_offline_proposal_data_ticket_id", ["ticketId"], {})
@Index("offline_request_id", ["offlineRequestId"], {})
@Entity("tbl_ins_offline_proposal_data", { schema: "itms_staging" })
export class TblInsOfflineProposalData {
    @PrimaryGeneratedColumn({ type: "int", name: "id" })
    id: number;

    @Column("int", { name: "owner_type", nullable: true })
    ownerType: number | null;

    @Column("varchar", { name: "address", nullable: true, length: 255 })
    address: string | null;

    @Column("varchar", { name: "state", nullable: true, length: 100 })
    state: string | null;

    @Column("int", { name: "city", nullable: true })
    city: number | null;

    @Column("varchar", { name: "city_name", nullable: true, length: 100 })
    cityName: string | null;

    @Column("varchar", { name: "pincode", nullable: true, length: 20 })
    pincode: string | null;

    @Column("varchar", { name: "gender", nullable: true, length: 100 })
    gender: string | null;

    @Column("varchar", { name: "marital_status", nullable: true, length: 50 })
    maritalStatus: string | null;

    @Column("date", { name: "dob", nullable: true })
    dob: string | null;

    @Column("varchar", { name: "annual_income", nullable: true, length: 100 })
    annualIncome: string | null;

    @Column("varchar", { name: "occupation", nullable: true, length: 100 })
    occupation: string | null;

    @Column("varchar", { name: "nominee_name", nullable: true, length: 63 })
    nomineeName: string | null;

    @Column("int", { name: "nominee_age", nullable: true })
    nomineeAge: number | null;

    @Column("date", { name: "nominee_dob", nullable: true })
    nomineeDob: string | null;

    @Column("varchar", { name: "nominee_relation", nullable: true, length: 100 })
    nomineeRelation: string | null;

    @Column("varchar", { name: "appointee_name", nullable: true, length: 63 })
    appointeeName: string | null;

    @Column("varchar", { name: "appointee_relation", nullable: true, length: 100 })
    appointeeRelation: string | null;

    @Column("int", { name: "ticket_id", nullable: true })
    ticketId: number | null;

    @Column("int", { name: "offline_request_id", nullable: true })
    offlineRequestId: number | null;

    @Column("datetime", { name: "created" })
    created: Date;

    @Column("datetime", { name: "modified", nullable: true })
    modified: Date | null;

    @Column("varchar", { name: "pan_card", nullable: true, length: 255 })
    panCard: string | null;

    @Column("varchar", { name: "aadhar_card_number", nullable: true, length: 255 })
    aadharCardNumber: string | null;

    @Column("text", { name: "address_2", nullable: true })
    address_2: string | null;

    @Column("text", { name: "address_3", nullable: true })
    address_3: string | null;
}
