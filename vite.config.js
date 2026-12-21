import { defineConfig } from 'vite';

export default defineConfig({
    base: './',
    server: {
        host: '0.0.0.0',
        port: 3000,
        allowedHosts: true,
    },
    optimizeDeps: {
        entries: ['index.html'],
    },
    preview: {
        host: '0.0.0.0',
        port: 3000,
        allowedHosts: true,
    },
    build: {
        rolldownOptions: {
            output: {
                codeSplitting: {
                    groups: [
                        {
                            name: 'lg-controls-basic',
                            test: /src\/components\/(surface|filters|button|circle|pill|card|slider|switch|input|knob|segmented|tabs|tooltip)\./,
                            priority: 35,
                        },
                        {
                            name: 'lg-controls-overlay',
                            test: /src\/components\/(dock|menu|popoverMenu|selectMenu|dropdownMenu|toast|modal|splitAction|slideConfirm|expandableCard|navbar|toolbar|bottomSheet)\./,
                            priority: 30,
                        },
                        {
                            name: 'lg-integrations',
                            test: /src\/(integrations|effects)\//,
                            priority: 25,
                        },
                        {
                            name: 'lg-core',
                            test: /src\/(core|types)\//,
                            priority: 20,
                        },
                    ],
                },
            },
        },
    },
});