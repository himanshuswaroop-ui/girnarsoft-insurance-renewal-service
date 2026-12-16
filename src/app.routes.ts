import { RouterModule, Routes } from "@nestjs/core";
import { AppModule } from "./app.module";
import { Constants } from "./config/constants/constants";
import { HealthLeadModule } from "./core/healthLead/healthLead.module";

const routes: Routes = [
    {
        path: Constants.ROUTES.BASE_ROUTE,
        module: AppModule,
        children: [],
    },
];

export const AppRoutes = RouterModule.register(routes);
