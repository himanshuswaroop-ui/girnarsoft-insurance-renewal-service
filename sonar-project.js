const sonarQubeScanner =  require('sonarqube-scanner');
sonarQubeScanner({
    serverUrl:  'http://172.50.4.25:9000',
    token : process.env.SONAR_TOKEN || "",
    options : {
        'sonar.projectName': 'Renewal Service',
        'sonar.projectKey': 'girnarsoft-insurance-renewal-service',
        'sonar.projectDescription': 'Renewal Service',
        'sonar.sources':  'src',
        'sonar.tests':  'test',
        'sonar.inclusions'  :  '**',
        'sonar.exclusions' : 'node_modules/**,dist/**,logs/**'
    }
}, () => {
    console.log("Error while loading SonarQube Scanner");
});
