import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { AppModule } from "../src/app.module";
// import logger from "../src/lib/winston-logger";
import chai from "chai";
import chaiHttp = require("chai-http");

chai.use(chaiHttp);
const expect: Chai.ExpectStatic = chai.expect;

let app: INestApplication;
beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
});

afterEach(async () => {
    await app.close();
});

describe("server health checks", function () {
    it("server instantiated without error", async function () {
        const result = await chai.request(app.getHttpServer()).get("/serverHealth");
        expect(result).to.have.status(200);
        // logger.info("Server has started");
    });
});
