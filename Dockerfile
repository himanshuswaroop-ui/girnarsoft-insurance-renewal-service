FROM 845742683201.dkr.ecr.ap-south-1.amazonaws.com/node:20.17.0 AS ts-remover
WORKDIR /usr/src/app
COPY package*.json ./
RUN apk --no-cache add --virtual builds-deps build-base python3
RUN npm install
COPY . .
EXPOSE 4062
RUN npm run build

FROM 845742683201.dkr.ecr.ap-south-1.amazonaws.com/node:20.17.0
LABEL product="renewal-service" maintainer="digvijay.singh@insurancedekho.com" application="renewal-service"
WORKDIR /usr/src/app
COPY --from=ts-remover /usr/src/app/dist/ ./
COPY --from=ts-remover /usr/src/app/newrelic.js ./
COPY --from=ts-remover /usr/src/app/node_modules ./node_modules
CMD ["main.js"]

# Done for build time reduce
# FROM 845742683201.dkr.ecr.ap-south-1.amazonaws.com/brokerage-renewal-service-stage:latest as ts-remover
# WORKDIR /usr/src/app
# COPY package*.json ./
# RUN npm install
# COPY . .
# RUN npm run build
# CMD ["dist/main.js"]