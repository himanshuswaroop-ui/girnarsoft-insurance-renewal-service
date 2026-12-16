if (process.env.NODE_ENV === "production") {
    // tslint:disable-next-line: no-var-requires
    require("newrelic");
}
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { NestExpressApplication } from "@nestjs/platform-express";
import { INestApplication, ValidationPipe } from "@nestjs/common";
import helmet from "helmet";
import bodyParser from "body-parser";
import robots from "express-robots-txt";
import methodOverride from "method-override";
import { DocumentBuilder, SwaggerCustomOptions, SwaggerModule } from "@nestjs/swagger";
import { ConfigService } from "@nestjs/config";
import { HttpExceptionFilter } from "./filters/httpException.filter";

class Main {
    private static instance: Main;

    public static getInstance() {
        if (!Main.instance) {
            Main.instance = new Main();
        }
        return Main.instance;
    }

    public async initServer() {
        const app: INestApplication = await NestFactory.create<NestExpressApplication>(AppModule);
        // app.useGlobalFilters(new HttpExceptionFilter())
        this.bootstrap(app);
        const port: number = this.getApplicationPORT(app);
        const environment = this.getApplicationEnvironment(app);
        await app.listen(port, () => {
            console.log("Renewal Service initializing in %s environment...", environment);
            console.log("Renewal Service initializing on %s port...", port);
        });
    }

    private bootstrap(app: INestApplication): void {
        this.initHelmet(app);
        this.initMethodOverride(app);
        this.initBodyParser(app);
        this.useValidationPipe(app);
        this.enableCORS(app);
        this.generateRobotsFile(app);
        this.initSwagger(app);
        process.on("unhandledRejection", (reason, promise) => {
            console.error("Unhandled Rejection at:", promise, "reason:", reason);
        });
    }

    private initHelmet(app: INestApplication): void {
        app.use(helmet());
    }

    private initMethodOverride(app: INestApplication): void {
        app.use(methodOverride("X-HTTP-Method-Override"));
    }

    private enableCORS(app: INestApplication): void {
        app.enableCors();
    }

    private generateRobotsFile(app: INestApplication): void {
        app.use(robots({ UserAgent: "*", Disallow: "/" }));
    }

    private useValidationPipe(app: INestApplication): void {
        app.useGlobalPipes(new ValidationPipe({ transform: true }));
    }
    private initBodyParser(app: INestApplication): void {
        // parse application/x-www-form-urlencoded
        app.use(
            bodyParser.urlencoded({
                extended: true,
                limit: "50mb",
            }),
        );

        // parse application/json
        app.use(
            bodyParser.json({
                type: "application/json",
                limit: "50mb",
            }),
        );
    }

    private initSwagger(app: INestApplication): void {
        const config = new DocumentBuilder()
            .setTitle("girnarsoft-insurance-renewal-service")
            .setDescription("API Description for Renewal Service")
            .setVersion("1.0")
            .build();
        const document = SwaggerModule.createDocument(app, config);

        const customOptions: SwaggerCustomOptions = {
            customSiteTitle: "renewal-service",
        };

        SwaggerModule.setup("/api-doc", app, document, customOptions);
    }

    private getApplicationPORT(app: INestApplication): number {
        const configService = app.get(ConfigService);
        return configService.get("PORT");
    }

    private getApplicationEnvironment(app: INestApplication): number {
        const configService = app.get(ConfigService);
        return configService.get("NODE_ENV");
    }
}

const main = Main.getInstance();
main.initServer();
