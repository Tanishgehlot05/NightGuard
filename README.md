# NightGuard

NightGuard is a planned project for the WeMakeDevs Night Shift Hackathon. Its intended purpose is to coordinate unattended software maintenance and verification using Tirion and Omega.

## Status

Repository and development environment setup only. The core NightGuard application, automated maintenance agents, crash recovery, and verification workflow have not yet been implemented or demonstrated. SonarQube Cloud onboarding and analysis require their own verification. No quality gate or unattended run has been claimed.

The application is intended to be developed with Tirion, with its agents running on Omega. The actual run logs, tests, quality gate evidence, and implementation documentation will be recorded as development progresses.

## License

MIT

## SonarQube Cloud

The public project is connected to [SonarQube Cloud](https://sonarcloud.io/summary/overall?id=Tanishgehlot05_NightGuard&branch=main) with automatic analysis enabled. The current Sonar way quality gate has not been changed. Setup-only analysis found no application code and the quality gate was not computed.

When Tirion implements the application, verify that the quality gate passes on the actual main branch code. For real coverage reporting, configure test coverage and switch this project to CI-based analysis (automatic and scanner-based analyses conflict). Generate a scoped Sonar analysis credential if available, store it only in GitHub Actions secrets as SONAR_TOKEN, configure the true coverage report path and retain the required quality gate without exceptions or relaxation. Report the real analysis outcome.
