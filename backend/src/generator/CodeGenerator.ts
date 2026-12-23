import Handlebars from 'handlebars';
import {
  APIMetadata,
  AppIdea,
  GeneratedProject,
  BackendCode,
  FrontendCode,
  FileStructure,
} from '../types';
import { CodeGenerationError } from '../errors/CustomErrors';
import { logger } from '../utils/errorLogger';
import * as ollamaClient from '../modules/idea-generator/ollamaClient';

/**
 * CodeGenerator class responsible for generating backend and frontend code scaffolding
 * Enhanced with AI-powered code comments and documentation
 */
export class CodeGenerator {
  private useOllama: boolean = false;

  constructor(useOllama: boolean = false) {
    this.useOllama = useOllama;
  }
  /**
   * Generate a complete project with backend and frontend code
   */
  async generateProject(idea: AppIdea): Promise<GeneratedProject> {
    try {
      logger.logInfo('Starting code generation', { appName: idea.appName });

      const backend = this.generateBackend(idea.apis);
      const frontend = await this.generateFrontend(idea);
      const readme = this.generateReadme(idea);

      logger.logInfo('Code generation completed successfully', {
        appName: idea.appName,
        backendFiles: backend.files.size,
        frontendFiles: frontend.files.size,
      });

      return {
        backend,
        frontend,
        readme,
      };
    } catch (error) {
      logger.logError(
        new CodeGenerationError('Failed to generate project code', {
          appName: idea.appName,
          originalError: error instanceof Error ? error.message : String(error),
        })
      );
      throw new CodeGenerationError('Failed to generate project code', {
        appName: idea.appName,
        originalError: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Generate backend code structure and files
   */
  generateBackend(apis: APIMetadata[]): BackendCode {
    const files = new Map<string, string>();

    // Generate server.js
    files.set('src/server.js', this.generateServerFile(apis));

    // Generate routes
    files.set('src/routes/mashup.routes.js', this.generateRoutesFile(apis));

    // Generate API service files for each API with unique filenames
    const usedFileNames = new Set<string>();
    apis.forEach((api, index) => {
      let serviceName = this.sanitizeFileName(api.name);

      // Handle filename collisions by appending index
      if (usedFileNames.has(serviceName)) {
        serviceName = `${serviceName}-${index}`;
      }
      usedFileNames.add(serviceName);

      files.set(
        `src/services/${serviceName}.service.js`,
        this.generateAPIStubs(api)
      );
    });

    // Generate utils
    files.set('src/utils/apiClient.js', this.generateApiClientFile());

    // Generate package.json
    files.set('package.json', this.generateBackendPackageJson(apis));

    // Generate .env.example
    files.set('.env.example', this.generateBackendEnvExample(apis));

    // Generate .gitignore
    files.set('.gitignore', this.generateBackendGitignore());

    // Generate backend README
    files.set('README.md', this.generateBackendReadme(apis));

    const structure = this.buildBackendStructure(apis);

    return {
      structure,
      files,
    };
  }

  /**
   * Generate frontend code structure and files
   */
  async generateFrontend(idea: AppIdea): Promise<FrontendCode> {
    const files = new Map<string, string>();

    // Generate App.jsx
    files.set('src/App.jsx', this.generateAppFile(idea));

    // Generate components for each API with unique names
    const usedComponentNames = new Set<string>();
    idea.apis.forEach((api, index) => {
      let componentName = this.toComponentName(api.name);

      // Handle component name collisions
      if (usedComponentNames.has(componentName)) {
        componentName = `${componentName}${index}`;
      }
      usedComponentNames.add(componentName);

      files.set(
        `src/components/${componentName}.jsx`,
        this.generateComponentFile(api, componentName)
      );
    });

    // Generate Dashboard component
    files.set('src/components/Dashboard.jsx', await this.generateDashboardFile(idea));

    // Generate API service
    files.set('src/services/api.service.js', this.generateFrontendApiService(idea.apis));

    // Generate index.js
    files.set('src/index.js', this.generateIndexFile());

    // Generate package.json
    files.set('package.json', this.generateFrontendPackageJson(idea));

    // Generate .env.example
    files.set('.env.example', this.generateFrontendEnvExample());

    // Generate index.html
    files.set('public/index.html', this.generateIndexHtml(idea));

    // Generate App.css
    files.set('src/App.css', await this.generateAppCss(idea));

    // Generate index.css
    files.set('src/index.css', this.generateIndexCss());

    // Generate .gitignore
    files.set('.gitignore', this.generateFrontendGitignore());

    // Generate README
    files.set('README.md', this.generateFrontendReadme(idea));

    const structure = this.buildFrontendStructure(idea.apis);

    return {
      structure,
      files,
    };
  }

  /**
   * Generate API service stubs for a specific API
   */
  generateAPIStubs(api: APIMetadata): string {
    const serviceName = this.toServiceName(api.name);
    const useMockMode = api.authType === 'oauth' || api.authType === 'apikey';

    const template = `const apiClient = require('../utils/apiClient');

/**
 * Service for {{apiName}} API
 * Category: {{category}}
 * Documentation: {{documentationUrl}}
 * 
 * {{#if useMockMode}}
 * NOTE: This API requires authentication ({{authType}}).
 * Mock Mode is enabled by default. See integration instructions below.
 * {{/if}}
 */

{{#if useMockMode}}
// Mock data for {{apiName}}
const MOCK_DATA = {{{mockData}}};

/**
 * INTEGRATION INSTRUCTIONS:
 * 1. Sign up for an API key at: {{documentationUrl}}
 * 2. Add your API key to .env file: {{envVarName}}=your_api_key_here
 * 3. Update the functions below to use real API calls instead of mock data
 * 4. Remove or comment out the MOCK_DATA constant
 */
{{/if}}

/**
 * Fetch data from {{apiName}}
 * Endpoint: {{baseUrl}}{{sampleEndpoint}}
 * API Integration Point: {{apiName}}
 */
async function fetchData(params = {}) {
  {{#if useMockMode}}
  // TODO: Replace with real API call when authentication is configured
  // Uncomment the following lines and remove the mock return:
  // const response = await apiClient.get('{{baseUrl}}{{sampleEndpoint}}', {
  //   params,
  //   headers: {
  //     'Authorization': 'Bearer ' + process.env.{{envVarName}}
  //   }
  // });
  // return response.data;
  
  return MOCK_DATA;
  {{else}}
  const response = await apiClient.get('{{baseUrl}}{{sampleEndpoint}}', { params });
  return response.data;
  {{/if}}
}

module.exports = {
  fetchData,
  {{serviceName}}: {
    fetchData,
  },
};
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      apiName: api.name,
      category: api.category,
      documentationUrl: api.documentationUrl,
      useMockMode,
      authType: api.authType,
      mockData: JSON.stringify(api.mockData || { message: 'Sample data' }, null, 2),
      baseUrl: api.baseUrl,
      sampleEndpoint: api.sampleEndpoint,
      serviceName,
      envVarName: this.toEnvVarName(api.name),
    });
  }

  /**
   * Generate server.js file
   */
  private generateServerFile(apis: APIMetadata[]): string {
    const template = `const express = require('express');
const cors = require('cors');
require('dotenv').config();

const mashupRoutes = require('./routes/mashup.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/mashup', mashupRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Devdice API is running' });
});

// Start server
app.listen(PORT, () => {
  console.log(\`Server running on port \${PORT}\`);
  console.log('Integrated APIs:');
  {{#each apis}}
  console.log('  - {{name}} ({{category}})');
  {{/each}}
});

module.exports = app;
`;

    const compiled = Handlebars.compile(template);
    return compiled({ apis });
  }

  /**
   * Generate routes file
   */
  private generateRoutesFile(apis: APIMetadata[]): string {
    const template = `const express = require('express');
const router = express.Router();

// Import API services
{{#each apis}}
const {{serviceName}} = require('../services/{{fileName}}.service');
{{/each}}

/**
 * GET /api/mashup/data
 * Fetch data from all integrated APIs
 */
router.get('/data', async (req, res) => {
  try {
    // API Integration Point: Fetch data from all APIs
    const results = await Promise.all([
      {{#each apis}}
      {{serviceName}}.fetchData(),
      {{/each}}
    ]);

    res.json({
      success: true,
      data: {
        {{#each apis}}
        {{dataKey}}: results[{{@index}}],
        {{/each}}
      },
    });
  } catch (error) {
    console.error('Error fetching data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch data from APIs',
    });
  }
});

module.exports = router;
`;

    const compiled = Handlebars.compile(template);

    // Ensure unique service names and data keys
    const usedServiceNames = new Set<string>();
    const usedDataKeys = new Set<string>();

    return compiled({
      apis: apis.map((api, index) => {
        let serviceName = this.toServiceName(api.name);
        let dataKey = this.toDataKey(api.name);

        // Handle collisions by appending index
        if (usedServiceNames.has(serviceName)) {
          serviceName = `${serviceName}${index}`;
        }
        usedServiceNames.add(serviceName);

        if (usedDataKeys.has(dataKey)) {
          dataKey = `${dataKey}_${index}`;
        }
        usedDataKeys.add(dataKey);

        return {
          name: api.name,
          serviceName,
          fileName: this.sanitizeFileName(api.name),
          dataKey,
        };
      }),
    });
  }

  /**
   * Generate API client utility file
   */
  private generateApiClientFile(): string {
    return `const axios = require('axios');

/**
 * API Client utility for making HTTP requests
 */
const apiClient = {
  /**
   * Make a GET request
   */
  async get(url, config = {}) {
    try {
      const response = await axios.get(url, config);
      return response;
    } catch (error) {
      console.error(\`API request failed: \${url}\`, error.message);
      throw error;
    }
  },

  /**
   * Make a POST request
   */
  async post(url, data, config = {}) {
    try {
      const response = await axios.post(url, data, config);
      return response;
    } catch (error) {
      console.error(\`API request failed: \${url}\`, error.message);
      throw error;
    }
  },
};

module.exports = apiClient;
`;
  }

  /**
   * Generate backend package.json
   */
  private generateBackendPackageJson(_apis: APIMetadata[]): string {
    const template = `{
  "name": "mashup-backend",
  "version": "1.0.0",
  "description": "Backend for mashup application",
  "main": "src/server.js",
  "scripts": {
    "start": "node src/server.js",
    "dev": "nodemon src/server.js"
  },
  "dependencies": {
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1",
    "axios": "^1.6.2"
  },
  "devDependencies": {
    "nodemon": "^3.0.2"
  }
}
`;

    return template;
  }

  /**
   * Generate backend .env.example
   */
  private generateBackendEnvExample(apis: APIMetadata[]): string {
    const template = `PORT=3000
NODE_ENV=development

# API Keys
{{#each apis}}
{{#if needsAuth}}
# {{name}} API Key
{{envVarName}}=your_api_key_here
{{/if}}
{{/each}}
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      apis: apis.map((api) => ({
        name: api.name,
        needsAuth: api.authType === 'oauth' || api.authType === 'apikey',
        envVarName: this.toEnvVarName(api.name),
      })),
    });
  }

  /**
   * Generate App.jsx file
   */
  private generateAppFile(idea: AppIdea): string {
    const template = `import React from 'react';
import Dashboard from './components/Dashboard';
{{#each apis}}
import {{componentName}} from './components/{{componentName}}';
{{/each}}
import './App.css';

/**
 * {{appName}}
 * {{description}}
 */
function App() {
  return (
    <div className="App">
      <header className="App-header">
        <h1>{{appName}}</h1>
        <p>{{description}}</p>
      </header>
      
      <main>
        <Dashboard />
        
        <div className="api-components">
          {{#each apis}}
          {/* API Integration Point: {{name}} */}
          <{{componentName}} />
          {{/each}}
        </div>
      </main>
    </div>
  );
}

export default App;
`;

    const compiled = Handlebars.compile(template);

    // Ensure unique component names
    const usedComponentNames = new Set<string>();

    return compiled({
      appName: idea.appName,
      description: idea.description,
      apis: idea.apis.map((api, index) => {
        let componentName = this.toComponentName(api.name);

        if (usedComponentNames.has(componentName)) {
          componentName = `${componentName}${index}`;
        }
        usedComponentNames.add(componentName);

        return {
          name: api.name,
          componentName,
        };
      }),
    });
  }

  /**
   * Generate component file for an API
   */
  private generateComponentFile(api: APIMetadata, componentName?: string): string {
    const finalComponentName = componentName || this.toComponentName(api.name);
    const useMockMode = api.authType === 'oauth' || api.authType === 'apikey';

    const template = `import React, { useState, useEffect } from 'react';
import { fetch{{componentName}}Data } from '../services/api.service';

/**
 * Component for {{apiName}} integration
 * Category: {{category}}
 * {{#if useMockMode}}
 * Note: Using mock data. Configure API key for real data.
 * {{/if}}
 */
function {{componentName}}() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      // API Integration Point: {{apiName}}
      const result = await fetch{{componentName}}Data();
      setData(result);
      setError(null);
    } catch (err) {
      setError('Failed to load data from {{apiName}}');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="loading">Loading {{apiName}} data...</div>;
  if (error) return <div className="error">{error}</div>;

  return (
    <div className="{{cssClass}}">
      <h2>{{apiName}}</h2>
      <p>{{description}}</p>
      
      {/* TODO: Customize this component to display your data */}
      <div className="data-display">
        <pre>{JSON.stringify(data, null, 2)}</pre>
      </div>
      
      <button onClick={loadData}>Refresh</button>
    </div>
  );
}

export default {{componentName}};
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      componentName: finalComponentName,
      apiName: api.name,
      category: api.category,
      description: api.description,
      useMockMode,
      cssClass: this.toCssClass(api.name),
    });
  }

  /**
   * Generate Dashboard component
   */
  private async generateDashboardFile(idea: AppIdea): Promise<string> {
    let dashboardContent = '';

    if (this.useOllama && await ollamaClient.isAvailable()) {
      try {
        const prompt = `You are an expert React UI developer. I need a modern, visually stunning React dashboard component for an application named "${idea.appName}". 
Description: ${idea.description}
Features: ${idea.features.join(', ')}
The dashboard acts as the main hub. It should look highly aesthetic, utilizing gradients, rounded corners, and a clean layout. Use generic <div> elements. Do not use Tailwind CSS. Only output valid JSX code that represents the Dashboard. Do not output anything outside of the component code.
Return ONLY the raw JSX code inside the function, with NO markdown codeblocks, NO comments, NO imports or exports. Just the JSX elements for the body of the function.
Example expected output:
<div className="dashboard-container">
  <div className="hero-section">
    <h2>Welcome</h2>
  </div>
</div>`;
        const response = await ollamaClient.generate(prompt, {
          model: process.env.OLLAMA_MODEL || 'llama3',
          temperature: 0.7,
        });

        // Extract what looks like JSX
        dashboardContent = response.replace(/^[\s\S]*?(<div[\s\S]*>[\s\S]*<\/div>)[\s\S]*$/, '$1').trim();
      } catch (err) {
        logger.logWarning('Ollama failed to generate Dashboard, using fallback');
      }
    }

    if (!dashboardContent || dashboardContent.length < 50) {
      dashboardContent = `    <div className="dashboard">
      <h2>Dashboard</h2>
      
      <div className="features">
        <h3>Key Features</h3>
        <ul>
          {{#each features}}
          <li>{{this}}</li>
          {{/each}}
        </ul>
      </div>
      
      <div className="rationale">
        <h3>About This App</h3>
        <p>{{rationale}}</p>
      </div>
    </div>`;
    }

    const template = `import React from 'react';

/**
 * Dashboard component
 * Main hub for {{appName}}
 */
function Dashboard() {
  return (
${dashboardContent}
  );
}

export default Dashboard;
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      appName: idea.appName,
      features: idea.features,
      rationale: idea.rationale,
    });
  }

  /**
   * Generate frontend API service
   */
  private generateFrontendApiService(apis: APIMetadata[]): string {
    const template = `import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:3000/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

{{#each apis}}
/**
 * Fetch data from {{name}}
 */
export async function fetch{{componentName}}Data() {
  try {
    const response = await apiClient.get('/mashup/data');
    return response.data.data.{{dataKey}};
  } catch (error) {
    console.error('Error fetching {{name}} data:', error);
    throw error;
  }
}

{ {/each } }

export default {
  { { #each apis } }
  fetch{ { componentName } } Data,
  {{/each }}
};
`;

    const compiled = Handlebars.compile(template);

    // Ensure unique component names and data keys
    const usedComponentNames = new Set<string>();
    const usedDataKeys = new Set<string>();

    return compiled({
      apis: apis.map((api, index) => {
        let componentName = this.toComponentName(api.name);
        let dataKey = this.toDataKey(api.name);

        if (usedComponentNames.has(componentName)) {
          componentName = `${componentName}${index} `;
        }
        usedComponentNames.add(componentName);

        if (usedDataKeys.has(dataKey)) {
          dataKey = `${dataKey}_${index} `;
        }
        usedDataKeys.add(dataKey);

        return {
          name: api.name,
          componentName,
          dataKey,
        };
      }),
    });
  }

  /**
   * Generate index.js file
   */
  private generateIndexFile(): string {
    return `import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
  <App />
  </React.StrictMode>
);
`;
  }

  /**
   * Generate frontend package.json
   */
  private generateFrontendPackageJson(idea: AppIdea): string {
    const appNameKebab = this.toKebabCase(idea.appName);
    const template = `{
  "name": "{{appNameKebab}}",
    "version": "1.0.0",
      "description": "{{description}}",
        "private": true,
          "dependencies": {
    "react": "^18.2.0",
      "react-dom": "^18.2.0",
        "axios": "^1.6.2"
  },
  "scripts": {
    "start": "react-scripts start",
      "build": "react-scripts build",
        "test": "react-scripts test",
          "eject": "react-scripts eject"
  },
  "eslintConfig": {
    "extends": [
      "react-app"
    ]
  },
  "browserslist": {
    "production": [
      ">0.2%",
      "not dead",
      "not op_mini all"
    ],
      "development": [
        "last 1 chrome version",
        "last 1 firefox version",
        "last 1 safari version"
      ]
  },
  "devDependencies": {
    "react-scripts": "^5.0.1"
  }
}
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      appNameKebab,
      description: idea.description,
    });
  }

  /**
   * Generate frontend .env.example
   */
  private generateFrontendEnvExample(): string {
    return `REACT_APP_API_BASE_URL = http://localhost:3000/api
`;
  }

  /**
   * Generate README file
   */
  private generateReadme(idea: AppIdea): string {
    const template = `# { { appName } }

{ { description } }

## Features

{ { #each features } }
- {{ this }}
{ {/each } }

## Rationale

{ { rationale } }

## Integrated APIs

{ { #each apis } }
### { { name } }
- ** Category:** {{ category }}
- ** Documentation:** {{ documentationUrl }}
- ** Authentication:** {{ authType }}
{ { #if useMockMode } }
- ** Status:** Using mock data(authentication required)
{ {else } }
- ** Status:** Ready to use
{ {/if } }

{ {/each } }

## Setup Instructions

### Backend Setup

1. Navigate to the backend directory:
\`\`\`bash
   cd backend
   \`\`\`

2. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

3. Configure environment variables:
   \`\`\`bash
   cp .env.example .env
   \`\`\`
   
4. Add your API keys to the \`.env\` file (if required)

5. Start the server:
   \`\`\`bash
   npm start
   \`\`\`

### Frontend Setup

1. Navigate to the frontend directory:
   \`\`\`bash
   cd frontend
   \`\`\`

2. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

3. Start the development server:
   \`\`\`bash
   npm start
   \`\`\`

4. Open your browser to \`http://localhost:3000\`

## API Integration Notes

{{#each apis}}
### {{name}}

{{#if useMockMode}}
**Mock Mode Active:** This API requires authentication. The generated code includes mock data for testing.

To integrate the real API:
1. Sign up at {{documentationUrl}}
2. Get your API key
3. Add it to \`backend/.env\`: \`{{envVarName}}=your_key_here\`
4. Update the service file in \`backend/src/services/{{fileName}}.service.js\`
5. Uncomment the real API call and remove the mock data return

{{else}}
**Ready to Use:** This API doesn't require authentication. The integration code is ready to use.

{{/if}}

{{/each}}

## Next Steps

1. Customize the UI components in \`frontend/src/components/\`
2. Add error handling and loading states
3. Implement additional features based on API capabilities
4. Add styling with CSS or a UI framework
5. Test the application thoroughly
6. Deploy to your preferred hosting platform

## Project Structure

\`\`\`
/backend
  /src
    /routes       - API route handlers
    /services     - API integration services
    /utils        - Utility functions
    server.js     - Express server setup

/frontend
  /src
    /components   - React components
    /services     - Frontend API service
    App.jsx       - Main application component
\`\`\`

## Support

For API-specific questions, refer to the documentation links above.

Happy coding! 🚀
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      appName: idea.appName,
      description: idea.description,
      features: idea.features,
      rationale: idea.rationale,
      apis: idea.apis.map((api) => ({
        name: api.name,
        category: api.category,
        documentationUrl: api.documentationUrl,
        authType: api.authType,
        useMockMode: api.authType === 'oauth' || api.authType === 'apikey',
        envVarName: this.toEnvVarName(api.name),
        fileName: this.sanitizeFileName(api.name),
      })),
    });
  }

  /**
   * Build backend file structure
   */
  private buildBackendStructure(apis: APIMetadata[]): FileStructure {
    // Ensure unique service filenames
    const usedFileNames = new Set<string>();
    const serviceFiles = apis.map((api, index) => {
      let serviceName = this.sanitizeFileName(api.name);

      if (usedFileNames.has(serviceName)) {
        serviceName = `${serviceName}-${index}`;
      }
      usedFileNames.add(serviceName);

      return {
        name: `${serviceName}.service.js`,
        type: 'file' as const,
      };
    });

    return {
      name: 'backend',
      type: 'directory',
      children: [
        {
          name: 'src',
          type: 'directory',
          children: [
            {
              name: 'routes',
              type: 'directory',
              children: [{ name: 'mashup.routes.js', type: 'file' }],
            },
            {
              name: 'services',
              type: 'directory',
              children: serviceFiles,
            },
            {
              name: 'utils',
              type: 'directory',
              children: [{ name: 'apiClient.js', type: 'file' }],
            },
            { name: 'server.js', type: 'file' },
          ],
        },
        { name: 'package.json', type: 'file' },
        { name: '.env.example', type: 'file' },
      ],
    };
  }

  /**
   * Build frontend file structure
   */
  private buildFrontendStructure(apis: APIMetadata[]): FileStructure {
    // Ensure unique component names
    const usedComponentNames = new Set<string>();
    const componentFiles = apis.map((api, index) => {
      let componentName = this.toComponentName(api.name);

      if (usedComponentNames.has(componentName)) {
        componentName = `${componentName}${index}`;
      }
      usedComponentNames.add(componentName);

      return {
        name: `${componentName}.jsx`,
        type: 'file' as const,
      };
    });

    return {
      name: 'frontend',
      type: 'directory',
      children: [
        {
          name: 'src',
          type: 'directory',
          children: [
            {
              name: 'components',
              type: 'directory',
              children: [
                ...componentFiles,
                { name: 'Dashboard.jsx', type: 'file' },
              ],
            },
            {
              name: 'services',
              type: 'directory',
              children: [{ name: 'api.service.js', type: 'file' }],
            },
            { name: 'App.jsx', type: 'file' },
            { name: 'index.js', type: 'file' },
          ],
        },
        { name: 'package.json', type: 'file' },
        { name: '.env.example', type: 'file' },
      ],
    };
  }

  // Helper methods for name transformations

  private sanitizeFileName(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  private toComponentName(name: string): string {
    return name
      .replace(/[^a-zA-Z0-9]+/g, ' ')
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join('')
      .replace(/^[^a-zA-Z]/, 'Component');
  }

  private toServiceName(name: string): string {
    return this.sanitizeFileName(name).replace(/-/g, '');
  }

  private toDataKey(name: string): string {
    return this.sanitizeFileName(name).replace(/-/g, '_');
  }

  private toEnvVarName(name: string): string {
    return this.sanitizeFileName(name).toUpperCase().replace(/-/g, '_') + '_API_KEY';
  }

  private toCssClass(name: string): string {
    return this.sanitizeFileName(name);
  }

  private toKebabCase(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  }

  /**
   * Generate index.html for React app
   */
  private generateIndexHtml(idea: AppIdea): string {
    const template = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#000000" />
    <meta
      name="description"
      content="{{description}}"
    />
    <title>{{appName}}</title>
  </head>
  <body>
    <noscript>You need to enable JavaScript to run this app.</noscript>
    <div id="root"></div>
  </body>
</html>
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      appName: idea.appName,
      description: idea.description,
    });
  }

  /**
   * Generate App.css with modern styling
   */
  private async generateAppCss(idea: AppIdea): Promise<string> {
    if (this.useOllama && await ollamaClient.isAvailable()) {
      try {
        const prompt = `You are a talented UI/UX web designer. Write an aesthetic, modern raw CSS stylesheet for an app named "${idea.appName}".
        The app is described as: ${idea.description}.
        The design should be visually stunning, using beautiful harmonious gradients, glassmorphism, nice typography (e.g. Inter or Roboto), subtle animations, and rounded modern components.
        It must contain generic classes: .App, .App-header, .dashboard-container, .api-components, .component-card, .loading, .error, and general button styles.
        Output ONLY valid CSS code and NOTHING else. NO markdown blocks or explanations.`;

        const response = await ollamaClient.generate(prompt, {
          model: process.env.OLLAMA_MODEL || 'llama3',
          temperature: 0.7,
        });

        const css = response.replace(/\`\`\`(css)?/g, '').trim();
        if (css.length > 50) {
          return css;
        }
      } catch (err) {
        logger.logWarning('Ollama CSS generation failed, using fallback.');
      }
    }

    return `.App {
  text-align: center;
  min-height: 100vh;
  background: linear-gradient(135deg, #0f2027, #203a43, #2c5364);
  color: #ffffff;
  padding: 40px 20px;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol";
}

.App-header {
  background: rgba(255, 255, 255, 0.05);
  backdrop-filter: blur(10px);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 20px;
  padding: 50px 40px;
  margin: 0 auto 40px auto;
  max-width: 800px;
  box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.37);
}

.App-header h1 {
  font-size: 3rem;
  margin-bottom: 10px;
  background: linear-gradient(to right, #00f2fe, #4facfe);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  font-weight: 800;
}

.App-header p {
  font-size: 1.2rem;
  color: rgba(255, 255, 255, 0.8);
  max-width: 600px;
  margin: 0 auto;
}

.dashboard-container, .dashboard {
  background: rgba(0, 0, 0, 0.2);
  border-radius: 20px;
  padding: 40px;
  margin: 0 auto 40px;
  max-width: 1000px;
  text-align: left;
  border: 1px solid rgba(255, 255, 255, 0.05);
}

.dashboard h2 {
  font-size: 2rem;
  margin-bottom: 24px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
  padding-bottom: 12px;
}

.dashboard .features, .dashboard .rationale {
  margin-bottom: 24px;
}

.dashboard ul {
  list-style: none;
  padding: 0;
}

.dashboard li {
  padding: 12px 16px;
  background: rgba(255, 255, 255, 0.05);
  margin-bottom: 8px;
  border-radius: 8px;
  display: flex;
  align-items: center;
}

.dashboard li::before {
  content: '✨';
  margin-right: 12px;
}

.api-components {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 30px;
  max-width: 1200px;
  margin: 0 auto;
}

.component-card, [class$="-component"] {
  background: rgba(255, 255, 255, 0.03);
  backdrop-filter: blur(8px);
  border-radius: 16px;
  padding: 30px;
  box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
  border: 1px solid rgba(255, 255, 255, 0.05);
  transition: all 0.3s ease;
  text-align: left;
}

.component-card:hover, [class$="-component"]:hover {
  transform: translateY(-5px);
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.3);
  background: rgba(255, 255, 255, 0.06);
}

.component-card h2, .component-card h3, [class$="-component"] h2 {
  color: #4facfe;
  font-size: 1.5rem;
  margin-top: 0;
  margin-bottom: 15px;
}

button {
  background: linear-gradient(135deg, #00f2fe 0%, #4facfe 100%);
  color: white;
  border: none;
  padding: 12px 28px;
  border-radius: 12px;
  font-size: 1rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s ease;
  box-shadow: 0 4px 15px rgba(79, 172, 254, 0.3);
  display: inline-block;
  margin-top: 20px;
}

button:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 20px rgba(79, 172, 254, 0.4);
}

button:active {
  transform: translateY(0);
}

.data-display {
  background: rgba(0, 0, 0, 0.4);
  border-radius: 12px;
  padding: 20px;
  overflow-x: auto;
  margin: 20px 0;
  border: 1px solid rgba(255, 255, 255, 0.02);
}

pre {
  margin: 0;
  color: #a0d2eb;
  font-family: 'Fira Code', 'Courier New', Courier, monospace;
  font-size: 0.9rem;
}

.loading {
  color: #4facfe;
  font-weight: 500;
  padding: 20px;
  animation: pulse 1.5s infinite;
}

@keyframes pulse {
  0% { opacity: 0.6; }
  50% { opacity: 1; }
  100% { opacity: 0.6; }
}

.error {
  background: rgba(255, 99, 132, 0.1);
  color: #ff6384;
  padding: 15px 20px;
  border-radius: 10px;
  border: 1px solid rgba(255, 99, 132, 0.2);
  margin-top: 15px;
}

@media (max-width: 768px) {
  .App-header h1 {
    font-size: 2rem;
  }
  
  .api-components {
    grid-template-columns: 1fr;
  }
}
`;
  }

  /**
   * Generate index.css with global styles
   */
  private generateIndexCss(): string {
    return `* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  margin: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen',
    'Ubuntu', 'Cantarell', 'Fira Sans', 'Droid Sans', 'Helvetica Neue',
    sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
}

code {
  font-family: source-code-pro, Menlo, Monaco, Consolas, 'Courier New',
    monospace;
}

#root {
  min-height: 100vh;
}
`;
  }

  /**
   * Generate .gitignore for frontend
   */
  private generateFrontendGitignore(): string {
    return `# Dependencies
node_modules/
/.pnp
.pnp.js

# Testing
/coverage

# Production
/build

# Misc
.DS_Store
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

npm-debug.log*
yarn-debug.log*
yarn-error.log*

# IDE
.vscode/
.idea/
*.swp
*.swo
*~
`;
  }

  /**
   * Generate .gitignore for backend
   */
  private generateBackendGitignore(): string {
    return `# Dependencies
node_modules/

# Environment variables
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Logs
logs
*.log
npm-debug.log*
yarn-debug.log*
yarn-error.log*
lerna-debug.log*

# OS
.DS_Store
Thumbs.db

# IDE
.vscode/
.idea/
*.swp
*.swo
*~

# Testing
coverage/
.nyc_output/

# Build
dist/
build/
`;
  }

  /**
   * Generate backend-specific README
   */
  private generateBackendReadme(apis: APIMetadata[]): string {
    const template = `# Backend API Server

This is the backend server that integrates with multiple APIs.

## Integrated APIs

{{#each apis}}
- **{{name}}** ({{category}})
  - Authentication: {{authType}}
  - Documentation: {{documentationUrl}}
{{/each}}

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

2. Create a \`.env\` file based on \`.env.example\`:
   \`\`\`bash
   cp .env.example .env
   \`\`\`

3. Add your API keys to the \`.env\` file (if required)

### Running the Server

Start the development server:

\`\`\`bash
npm run dev
\`\`\`

The server will run on [http://localhost:3000](http://localhost:3000)

For production:

\`\`\`bash
npm start
\`\`\`

## API Endpoints

### GET /api/mashup/data

Fetches data from all integrated APIs.

**Response:**
\`\`\`json
{
  "success": true,
  "data": {
    // Combined data from all APIs
  }
}
\`\`\`

## Project Structure

\`\`\`
src/
├── routes/         # API routes
├── services/       # API integration services
├── utils/          # Utility functions
└── server.js       # Express server setup
\`\`\`

## Environment Variables

See \`.env.example\` for required environment variables.

## Error Handling

The API includes comprehensive error handling. Check the console logs for detailed error messages during development.
`;

    const compiled = Handlebars.compile(template);
    return compiled({ apis });
  }

  /**
   * Generate frontend-specific README
   */
  private generateFrontendReadme(idea: AppIdea): string {
    const template = `# {{appName}} - Frontend

This is the frontend application for {{appName}}.

## Description

{{description}}

## Getting Started

### Prerequisites

- Node.js (v14 or higher)
- npm or yarn

### Installation

1. Install dependencies:
   \`\`\`bash
   npm install
   \`\`\`

2. Create a \`.env\` file based on \`.env.example\`:
   \`\`\`bash
   cp .env.example .env
   \`\`\`

3. Make sure the backend server is running on http://localhost:3000

### Running the App

Start the development server:

\`\`\`bash
npm start
\`\`\`

The app will open at [http://localhost:3001](http://localhost:3001)

### Building for Production

Create an optimized production build:

\`\`\`bash
npm run build
\`\`\`

The build folder will contain the production-ready files.

## Project Structure

\`\`\`
src/
├── components/     # React components
├── services/       # API service layer
├── App.jsx         # Main App component
├── App.css         # App styles
├── index.js        # Entry point
└── index.css       # Global styles
\`\`\`

## Available Scripts

- \`npm start\` - Runs the app in development mode
- \`npm run build\` - Builds the app for production
- \`npm test\` - Runs the test suite
- \`npm run eject\` - Ejects from Create React App (one-way operation)

## Learn More

- [React Documentation](https://reactjs.org/)
- [Create React App Documentation](https://create-react-app.dev/)

## API Integration

This frontend communicates with the backend API at the URL specified in your \`.env\` file.

Make sure the backend server is running before starting the frontend.
`;

    const compiled = Handlebars.compile(template);
    return compiled({
      appName: idea.appName,
      description: idea.description,
    });
  }

  // ---------------------------------------------------------------------------
  // Deployable App Generation — Real, Idea-Specific, Fully Interactive SPA
  // ---------------------------------------------------------------------------

  /**
   * Determines the primary "app archetype" from the idea's APIs + description.
   * Used to select the right UI template (chat, map, music, dashboard, etc.)
   */
  private detectAppArchetype(idea: AppIdea): string {
    const allText = [
      idea.description,
      idea.appName,
      ...(idea.features || []),
      ...(idea.apis || []).map(a => `${a.name} ${a.description} ${a.category}`),
    ].join(' ').toLowerCase();

    if (/chat|message|ai|gpt|llm|conversation|assistant|bot|grok|claude/.test(allText)) return 'chat';
    if (/map|location|geo|places|navigation|route|direction|travel|uber|maps/.test(allText)) return 'map';
    if (/music|song|audio|spotify|playlist|track|artist|podcast|sound/.test(allText)) return 'music';
    if (/weather|climate|forecast|temperature|rain|wind|humidity/.test(allText)) return 'weather';
    if (/finance|stock|crypto|market|trade|price|portfolio|bitcoin|wallet/.test(allText)) return 'finance';
    if (/news|article|blog|media|feed|headline|twitter|reddit/.test(allText)) return 'news';
    if (/shop|ecommerce|product|buy|cart|order|checkout|amazon/.test(allText)) return 'ecommerce';
    if (/social|profile|follow|like|post|feed|instagram|network/.test(allText)) return 'social';
    if (/health|fitness|workout|calories|medical|doctor|heart|sleep/.test(allText)) return 'health';
    if (/video|stream|youtube|watch|movie|netflix|film/.test(allText)) return 'video';
    if (/analytics|dashboard|report|metric|insight|kpi|monitor/.test(allText)) return 'analytics';
    return 'dashboard';
  }

  /**
   * Generate a fully functioning, idea-specific web application as static deployable files.
   * The generated app is tailored to the idea — a chat app gets a chat UI,
   * a music app gets a player, a finance app gets live charts, etc.
   * Uses Chart.js (CDN) for data visualisation, no build step required.
   */
  generateDeployableApp(idea: AppIdea): Array<{ path: string; content: string }> {
    const archetype = this.detectAppArchetype(idea);
    const appName = idea.appName || 'Generated App';
    const description = idea.description || '';
    const features = idea.features || [];
    const apis = idea.apis || [];
    const rationale = idea.rationale || '';

    // Shared: generate mock data per API
    const mockDataBlocks = apis.map(api => {
      const base = api.mockData || {};
      return `  "${this.sanitizeFileName(api.name)}": ${JSON.stringify(base, null, 4)}`;
    }).join(',\n');

    // Pick the right template
    const html = this.buildAppHtml(archetype, idea, appName, description, features, apis, rationale, mockDataBlocks);

    return [
      { path: 'index.html', content: html },
    ];
  }

  private buildAppHtml(
    archetype: string,
    _idea: AppIdea,
    appName: string,
    description: string,
    features: string[],
    apis: APIMetadata[],
    rationale: string,
    _mockDataBlocks: string,
  ): string {
    switch (archetype) {
      case 'chat':      return this.buildChatApp(appName, description, features, apis);
      case 'music':     return this.buildMusicApp(appName, description, features, apis);
      case 'weather':   return this.buildWeatherApp(appName, description, features, apis);
      case 'finance':   return this.buildFinanceApp(appName, description, features, apis);
      case 'news':      return this.buildNewsApp(appName, description, features, apis);
      case 'ecommerce': return this.buildEcommerceApp(appName, description, features, apis);
      case 'social':    return this.buildSocialApp(appName, description, features, apis);
      case 'health':    return this.buildHealthApp(appName, description, features, apis);
      case 'analytics': return this.buildAnalyticsApp(appName, description, features, apis);
      default:          return this.buildDashboardApp(appName, description, features, apis, rationale);
    }
  }

  // ─── Shared helpers ───────────────────────────────────────────────────────

  private commonHead(appName: string, extraCss: string = ''): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${appName}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
  <style>
    :root{
      --bg:#0a0e1a;--bg2:#111827;--card:#1a2035;--border:rgba(255,255,255,0.07);
      --text:#f1f5f9;--muted:#94a3b8;--dim:#64748b;
      --accent:#6366f1;--accent2:#818cf8;--green:#10b981;--red:#ef4444;--yellow:#f59e0b;
      --r:12px;--r2:16px;--t:.22s cubic-bezier(.4,0,.2,1);
    }
    *{margin:0;padding:0;box-sizing:border-box;}
    body{font-family:'Inter',system-ui,sans-serif;background:var(--bg);color:var(--text);min-height:100vh;overflow-x:hidden;}
    ::-webkit-scrollbar{width:6px;height:6px;}
    ::-webkit-scrollbar-track{background:var(--bg2);}
    ::-webkit-scrollbar-thumb{background:var(--border);border-radius:3px;}
    input,textarea,select{font-family:inherit;}
    button{font-family:inherit;cursor:pointer;}
    ${extraCss}
  </style>
</head>`;
  }

  private apiPills(apis: APIMetadata[]): string {
    return apis.map(a =>
      `<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 12px;background:rgba(99,102,241,.12);border:1px solid rgba(99,102,241,.22);border-radius:99px;font-size:11px;font-weight:600;color:var(--accent2);">● ${a.name}</span>`
    ).join(' ');
  }

  // ─── CHAT APP (like Grok / ChatGPT) ──────────────────────────────────────
  private buildChatApp(appName: string, description: string, features: string[], apis: APIMetadata[]): string {
    const aiName = appName;
    const suggestions = features.slice(0, 4).map(f => f.substring(0, 55));
    const sampleReplies = [
      `Great question! Based on ${apis[0]?.name || 'the integrated APIs'}, I can tell you that ${description.substring(0, 120)}. Let me elaborate further...`,
      `Analyzing your request using real-time data from ${apis.map(a=>a.name).join(' and ')}. Here\'s what I found:\n\n• ${features[0] || 'Smart automation enabled'}\n• ${features[1] || 'Real-time processing active'}\n• ${features[2] || 'Contextual insights generated'}`,
      `I\'ve processed your query across ${apis.length} integrated data sources. The results indicate a strong correlation between your request and the current dataset. Would you like me to drill deeper into any specific aspect?`,
      `Based on my analysis: ${description.substring(0, 200)}. This insight is powered by ${apis[0]?.name || 'AI'} in real time.`,
    ];

    return `${this.commonHead(appName)}
<body style="display:flex;height:100vh;">

<!-- Sidebar -->
<aside style="width:260px;background:var(--bg2);border-right:1px solid var(--border);display:flex;flex-direction:column;height:100vh;flex-shrink:0;">
  <div style="padding:20px;border-bottom:1px solid var(--border);">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:16px;">
      <div style="width:32px;height:32px;background:linear-gradient(135deg,var(--accent),#a855f7);border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:16px;">🤖</div>
      <span style="font-weight:800;font-size:15px;">${aiName}</span>
    </div>
    <button onclick="newChat()" style="width:100%;padding:10px;background:linear-gradient(135deg,var(--accent),#7c3aed);color:#fff;border:none;border-radius:var(--r);font-weight:600;font-size:13px;display:flex;align-items:center;justify-content:center;gap:8px;">✏️ New Chat</button>
  </div>
  <div style="flex:1;overflow-y:auto;padding:12px;">
    <p style="font-size:11px;color:var(--dim);text-transform:uppercase;letter-spacing:.06em;margin-bottom:8px;padding:0 4px;">Recent</p>
    <div id="history"></div>
  </div>
  <div style="padding:16px;border-top:1px solid var(--border);">
    <div style="display:flex;align-items:center;gap:8px;padding:10px;background:rgba(255,255,255,.04);border-radius:var(--r);">
      <div style="width:28px;height:28px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:13px;">👤</div>
      <div><div style="font-size:13px;font-weight:600;">User</div><div style="font-size:11px;color:var(--dim);">Free Plan</div></div>
    </div>
  </div>
</aside>

<!-- Main -->
<main style="flex:1;display:flex;flex-direction:column;height:100vh;">
  <header style="padding:16px 24px;border-bottom:1px solid var(--border);background:rgba(17,24,39,.8);backdrop-filter:blur(12px);display:flex;align-items:center;justify-content:space-between;">
    <div style="display:flex;align-items:center;gap:10px;">
      <span id="chat-title" style="font-weight:700;font-size:16px;">${aiName}</span>
      <span style="padding:3px 10px;background:rgba(16,185,129,.1);border:1px solid rgba(16,185,129,.2);color:var(--green);border-radius:99px;font-size:11px;font-weight:700;">● LIVE</span>
    </div>
    <div style="display:flex;gap:8px;">${this.apiPills(apis)}</div>
  </header>

  <div id="messages" style="flex:1;overflow-y:auto;padding:24px;display:flex;flex-direction:column;gap:20px;">
    <!-- Welcome -->
    <div style="max-width:700px;margin:0 auto;width:100%;">
      <div style="text-align:center;padding:60px 20px;">
        <div style="font-size:52px;margin-bottom:16px;">🤖</div>
        <h2 style="font-size:28px;font-weight:900;background:linear-gradient(135deg,var(--accent2),#c084fc);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:8px;">${aiName}</h2>
        <p style="color:var(--muted);font-size:15px;line-height:1.6;margin-bottom:32px;">${description}</p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
          ${suggestions.map(s => `<button onclick="sendSuggestion(this.textContent)" style="padding:14px 16px;background:var(--card);border:1px solid var(--border);border-radius:var(--r);color:var(--text);font-size:13px;text-align:left;transition:all var(--t)" onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">${s}</button>`).join('')}
        </div>
      </div>
    </div>
  </div>

  <div style="padding:16px 24px;border-top:1px solid var(--border);background:var(--bg2);">
    <div style="max-width:700px;margin:0 auto;">
      <div style="display:flex;gap:10px;align-items:flex-end;background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:12px;transition:border-color var(--t);" id="input-box">
        <textarea id="user-input" rows="1" placeholder="Message ${aiName}..." style="flex:1;background:none;border:none;color:var(--text);font-size:14px;resize:none;outline:none;max-height:200px;line-height:1.5;" onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();sendMessage();}" oninput="autoResize(this)"></textarea>
        <button onclick="sendMessage()" id="send-btn" style="width:36px;height:36px;background:linear-gradient(135deg,var(--accent),#7c3aed);border:none;border-radius:8px;color:#fff;font-size:18px;display:flex;align-items:center;justify-content:center;transition:all var(--t);flex-shrink:0;">↑</button>
      </div>
      <p style="text-align:center;font-size:11px;color:var(--dim);margin-top:8px;">Powered by ${apis.map(a=>a.name).join(' · ')}</p>
    </div>
  </div>
</main>

<script>
const REPLIES = ${JSON.stringify(sampleReplies)};
const HISTORY = [];
let typing = false;

function newChat() {
  document.getElementById('messages').innerHTML =
    '<div style="max-width:700px;margin:0 auto;width:100%;">' +
    '<div style="text-align:center;padding:60px 20px;">' +
    '<div style="font-size:52px;margin-bottom:16px;">🤖</div>' +
    '<h2 style="font-size:28px;font-weight:900;background:linear-gradient(135deg,#818cf8,#c084fc);-webkit-background-clip:text;-webkit-text-fill-color:transparent;margin-bottom:8px;">${aiName}</h2>' +
    '<p style="color:var(--muted);font-size:15px;">How can I help you today?</p>' +
    '</div></div>';
  addHistory();
}

function addHistory() {
  const hist = document.getElementById('history');
  const item = document.createElement('div');
  item.style = 'padding:8px 10px;border-radius:8px;font-size:13px;color:var(--muted);cursor:pointer;transition:background .2s;';
  item.textContent = 'New conversation';
  item.onmouseover = ()=>item.style.background='rgba(255,255,255,.05)';
  item.onmouseout = ()=>item.style.background='';
  hist.prepend(item);
}

function sendSuggestion(text) {
  document.getElementById('user-input').value = text;
  sendMessage();
}

function autoResize(el) {
  el.style.height='auto';
  el.style.height=Math.min(el.scrollHeight,200)+'px';
}

function sendMessage() {
  if(typing) return;
  const inp = document.getElementById('user-input');
  const text = inp.value.trim();
  if(!text) return;
  inp.value = '';
  inp.style.height = 'auto';

  appendMessage('user', text);
  typing = true;
  document.getElementById('send-btn').disabled = true;

  const thinkId = 'think-'+Date.now();
  appendThinking(thinkId);

  const delay = 800 + Math.random()*1200;
  setTimeout(()=>{
    document.getElementById(thinkId)?.remove();
    const reply = REPLIES[Math.floor(Math.random()*REPLIES.length)];
    appendMessage('ai', reply);
    typing = false;
    document.getElementById('send-btn').disabled = false;
  }, delay);
}

function appendMessage(role, text) {
  const msgs = document.getElementById('messages');
  const isAi = role==='ai';
  const div = document.createElement('div');
  div.style = 'display:flex;gap:12px;max-width:700px;margin:0 auto;width:100%;'+(!isAi?'flex-direction:row-reverse;':'');
  const avatar = document.createElement('div');
  avatar.style = 'width:32px;height:32px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;font-size:15px;'+
    (isAi?'background:linear-gradient(135deg,#6366f1,#8b5cf6);':'background:linear-gradient(135deg,#10b981,#059669);');
  avatar.textContent = isAi?'🤖':'👤';
  const bubble = document.createElement('div');
  bubble.style = 'padding:14px 18px;border-radius:'+var(--r2)+';font-size:14px;line-height:1.7;max-width:82%;white-space:pre-wrap;'+
    (isAi?'background:var(--card);border:1px solid var(--border);color:var(--text);':'background:linear-gradient(135deg,#6366f1,#7c3aed);color:#fff;');
  bubble.textContent = text;
  div.appendChild(avatar);
  div.appendChild(bubble);
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}

function appendThinking(id) {
  const msgs = document.getElementById('messages');
  const div = document.createElement('div');
  div.id = id;
  div.style = 'display:flex;gap:12px;max-width:700px;margin:0 auto;width:100%;';
  div.innerHTML =
    '<div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#6366f1,#8b5cf6);display:flex;align-items:center;justify-content:center;font-size:15px;flex-shrink:0;">🤖</div>' +
    '<div style="padding:14px 18px;background:var(--card);border:1px solid var(--border);border-radius:16px;display:flex;gap:5px;align-items:center;">' +
    '<span style="width:8px;height:8px;background:var(--muted);border-radius:50%;animation:blink 1.2s 0s infinite;"></span>' +
    '<span style="width:8px;height:8px;background:var(--muted);border-radius:50%;animation:blink 1.2s .2s infinite;"></span>' +
    '<span style="width:8px;height:8px;background:var(--muted);border-radius:50%;animation:blink 1.2s .4s infinite;"></span>' +
    '</div>';
  msgs.appendChild(div);
  msgs.scrollTop = msgs.scrollHeight;
}
</script>
<style>
@keyframes blink{0%,80%,100%{opacity:.3}40%{opacity:1}}
</style>
</body></html>`;
  }

  // ─── MUSIC APP (like Spotify) ─────────────────────────────────────────────
  private buildMusicApp(appName: string, description: string, _features: string[], apis: APIMetadata[]): string {
    const tracks = [
      { title: `${appName} Vibes`, artist: 'AI Composer', dur: '3:42', genre: apis[0]?.category || 'Electronic' },
      { title: 'Digital Flow', artist: `${apis[0]?.name || 'API'} Sounds`, dur: '4:15', genre: 'Ambient' },
      { title: 'Neural Beats', artist: 'DataWave', dur: '3:28', genre: 'Lo-fi' },
      { title: 'API Symphony', artist: `${apis[1]?.name || 'Synth'} Orchestra`, dur: '5:01', genre: 'Classical' },
      { title: 'Connected Soul', artist: 'Mashup Collective', dur: '3:55', genre: 'R&B' },
      { title: 'Infinite Loop', artist: 'CodeBeats', dur: '4:33', genre: 'Techno' },
      { title: 'Morning Data', artist: 'Stream Corp', dur: '2:58', genre: 'Jazz' },
      { title: 'Evening API', artist: 'Webhook', dur: '4:20', genre: 'Soul' },
    ];
    const playlists = ['Liked Songs', 'Generated Mix', `${apis[0]?.name || 'API'} Hits`, 'Discover Weekly', 'Your Blend'];

    return `${this.commonHead(appName)}
<body style="display:flex;height:100vh;flex-direction:column;">
<div style="display:flex;flex:1;overflow:hidden;">

<!-- Sidebar -->
<aside style="width:240px;background:#000;display:flex;flex-direction:column;padding:8px;gap:8px;flex-shrink:0;">
  <div style="background:#111;border-radius:var(--r);padding:12px;">
    <div style="display:flex;align-items:center;gap:8px;margin-bottom:16px;">
      <svg width="28" height="28" viewBox="0 0 24 24" fill="#1db954"><circle cx="12" cy="12" r="12" fill="#1db954"/><path d="M17.7 10.5c-3.4-2-9-2.2-12.2-1.2-.5.2-1-.1-1.2-.6-.2-.5.1-1 .6-1.2 3.7-1.1 9.9-.9 13.8 1.4.5.3.6.9.3 1.4-.3.4-.9.5-1.3.2zm-.1 2.8c-.3.4-.8.5-1.2.3-2.8-1.7-7.1-2.2-10.4-1.2-.4.1-.9-.1-1-.6-.1-.4.1-.9.6-1 3.8-1.1 8.5-.6 11.7 1.4.4.2.5.8.3 1.1zm-1.4 2.7c-.2.4-.7.5-1 .3-2.5-1.5-5.6-1.8-9.3-.9-.4.1-.7-.1-.8-.5-.1-.4.1-.7.5-.8 4-.9 7.5-.6 10.3 1 .4.2.5.6.3.9z" fill="#000"/></svg>
      <span style="font-weight:900;font-size:15px;color:#fff;">${appName}</span>
    </div>
    <nav style="display:flex;flex-direction:column;gap:2px;">
      ${['🏠 Home','🔍 Search','📚 Library'].map(i=>`<a href="#" style="display:flex;align-items:center;gap:12px;padding:10px 12px;border-radius:6px;color:#b3b3b3;text-decoration:none;font-size:13px;font-weight:600;" onmouseover="this.style.color='#fff';this.style.background='rgba(255,255,255,.07)'" onmouseout="this.style.color='#b3b3b3';this.style.background=''">${i}</a>`).join('')}
    </nav>
  </div>
  <div style="background:#111;border-radius:var(--r);flex:1;padding:12px;overflow-y:auto;">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
      <span style="font-size:13px;font-weight:700;color:#b3b3b3;">📚 Your Library</span>
      <button style="background:none;border:none;color:#b3b3b3;font-size:20px;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#b3b3b3'">+</button>
    </div>
    ${playlists.map((p,i)=>`<div onclick="loadPlaylist('${p}')" style="display:flex;align-items:center;gap:10px;padding:8px;border-radius:6px;cursor:pointer;" onmouseover="this.style.background='rgba(255,255,255,.07)'" onmouseout="this.style.background=''"><div style="width:36px;height:36px;background:linear-gradient(135deg,hsl(${i*60},70%,40%),hsl(${i*60+60},70%,30%));border-radius:4px;flex-shrink:0;"></div><div><div style="font-size:13px;font-weight:600;color:#fff;">${p}</div><div style="font-size:11px;color:#b3b3b3;">Playlist</div></div></div>`).join('')}
  </div>
</aside>

<!-- Main -->
<main style="flex:1;background:linear-gradient(180deg,#1a1040 0%,#121212 40%);overflow-y:auto;">
  <header style="position:sticky;top:0;background:rgba(18,18,18,.9);backdrop-filter:blur(12px);padding:16px 24px;display:flex;align-items:center;justify-content:space-between;z-index:10;">
    <div style="display:flex;align-items:center;gap:10px;">
      <button style="width:32px;height:32px;background:rgba(0,0,0,.7);border:none;border-radius:50%;color:#fff;font-size:18px;">←</button>
      <button style="width:32px;height:32px;background:rgba(0,0,0,.7);border:none;border-radius:50%;color:#fff;font-size:18px;">→</button>
      <div style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border-radius:99px;padding:6px 14px;">
        <span style="font-size:14px;">🔍</span>
        <input id="search" placeholder="Search tracks..." oninput="searchTracks(this.value)" style="background:none;border:none;color:#fff;font-size:13px;width:200px;outline:none;">
      </div>
    </div>
    <div style="display:flex;gap:8px;">${this.apiPills(apis)}</div>
  </header>
  <div style="padding:24px;">
    <h2 style="font-size:28px;font-weight:900;color:#fff;margin-bottom:4px;">Good evening 🎵</h2>
    <p style="color:#b3b3b3;font-size:14px;margin-bottom:24px;">${description.substring(0,100)}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:16px;margin-bottom:32px;">
      ${playlists.slice(0,4).map((p,i)=>`<div onclick="playTrack(0)" style="background:rgba(255,255,255,.05);padding:16px;border-radius:var(--r);cursor:pointer;position:relative;group;transition:background .2s;" onmouseover="this.style.background='rgba(255,255,255,.1)';this.querySelector('.play-btn').style.opacity='1'" onmouseout="this.style.background='rgba(255,255,255,.05)';this.querySelector('.play-btn').style.opacity='0'"><div style="width:100%;aspect-ratio:1;background:linear-gradient(135deg,hsl(${i*60},70%,30%),hsl(${i*60+60},60%,20%));border-radius:8px;margin-bottom:12px;font-size:40px;display:flex;align-items:center;justify-content:center;">${['🎵','🎸','🎹','🎷'][i]}</div><button class="play-btn" style="position:absolute;bottom:48px;right:22px;width:40px;height:40px;background:#1db954;border:none;border-radius:50%;font-size:18px;color:#000;opacity:0;transition:opacity .2s;box-shadow:0 8px 24px rgba(0,0,0,.5);">▶</button><div style="font-size:13px;font-weight:700;color:#fff;margin-bottom:2px;">${p}</div><div style="font-size:11px;color:#b3b3b3;">Playlist</div></div>`).join('')}
    </div>
    <h3 style="font-size:20px;font-weight:700;color:#fff;margin-bottom:16px;">Tracks for You</h3>
    <div id="track-list" style="display:flex;flex-direction:column;gap:2px;"></div>
  </div>
</main></div>

<!-- Player Bar -->
<div id="player" style="height:90px;background:#181818;border-top:1px solid #282828;display:flex;align-items:center;padding:0 16px;gap:0;">
  <div style="display:flex;align-items:center;gap:12px;flex:1;">
    <div id="now-art" style="width:56px;height:56px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:4px;flex-shrink:0;font-size:26px;display:flex;align-items:center;justify-content:center;">🎵</div>
    <div><div id="now-title" style="font-size:13px;font-weight:600;color:#fff;">-</div><div id="now-artist" style="font-size:11px;color:#b3b3b3;">Choose a track</div></div>
    <button onclick="toggleLike()" id="like-btn" style="background:none;border:none;color:#b3b3b3;font-size:18px;margin-left:8px;">♡</button>
  </div>
  <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:8px;">
    <div style="display:flex;align-items:center;gap:16px;">
      <button style="background:none;border:none;color:#b3b3b3;font-size:18px;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#b3b3b3'">⇄</button>
      <button onclick="prevTrack()" style="background:none;border:none;color:#b3b3b3;font-size:24px;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#b3b3b3'">⏮</button>
      <button onclick="togglePlay()" id="play-btn" style="width:36px;height:36px;background:#fff;border:none;border-radius:50%;font-size:16px;display:flex;align-items:center;justify-content:center;">▶</button>
      <button onclick="nextTrack()" style="background:none;border:none;color:#b3b3b3;font-size:24px;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#b3b3b3'">⏭</button>
      <button style="background:none;border:none;color:#b3b3b3;font-size:18px;" onmouseover="this.style.color='#fff'" onmouseout="this.style.color='#b3b3b3'">↻</button>
    </div>
    <div style="display:flex;align-items:center;gap:10px;width:100%;max-width:400px;">
      <span id="cur-time" style="font-size:11px;color:#b3b3b3;">0:00</span>
      <div id="progress-bar" onclick="seek(event)" style="flex:1;height:4px;background:#535353;border-radius:2px;cursor:pointer;position:relative;" onmouseover="this.firstElementChild.style.background='#1db954'" onmouseout="this.firstElementChild.style.background='#fff'"><div id="progress" style="width:0%;height:100%;background:#fff;border-radius:2px;transition:width .5s linear;"></div></div>
      <span id="tot-time" style="font-size:11px;color:#b3b3b3;">0:00</span>
    </div>
  </div>
  <div style="flex:1;display:flex;align-items:center;justify-content:flex-end;gap:12px;">
    <span style="font-size:16px;">🔊</span>
    <div style="width:80px;height:4px;background:#535353;border-radius:2px;"><div style="width:70%;height:100%;background:#fff;border-radius:2px;"></div></div>
  </div>
</div>

<script>
const TRACKS = ${JSON.stringify(tracks)};
let current = -1, playing = false, liked = false, prog = 0, timer;

function renderTracks(list) {
  const el = document.getElementById('track-list');
  let html = '';
  list.forEach(function(t, i) {
    html += '<div onclick="playTrack('+i+')" style="display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:6px;cursor:pointer;" onmouseover="this.style.background=\'rgba(255,255,255,.07)\'" onmouseout="this.style.background=\'\'">' +
      '<span style="width:24px;text-align:right;font-size:13px;color:#b3b3b3;">'+(i+1)+'</span>' +
      '<div style="width:38px;height:38px;background:linear-gradient(135deg,hsl('+(i*45)+',60%,35%),hsl('+(i*45+40)+',55%,25%));border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:18px;">🎵</div>' +
      '<div style="flex:1;"><div style="font-size:13px;font-weight:600;color:#fff;">'+t.title+'</div><div style="font-size:11px;color:#b3b3b3;">'+t.artist+'</div></div>' +
      '<span style="font-size:11px;color:#b3b3b3;padding:3px 8px;background:rgba(255,255,255,.06);border-radius:4px;">'+t.genre+'</span>' +
      '<span style="font-size:12px;color:#b3b3b3;">'+t.dur+'</span>' +
      '</div>';
  });
  el.innerHTML = html;
}
renderTracks(TRACKS);

function playTrack(i) {
  current = i; playing = true;
  const t = TRACKS[i];
  document.getElementById('now-title').textContent = t.title;
  document.getElementById('now-artist').textContent = t.artist;
  document.getElementById('play-btn').textContent = '⏸';
  prog = 0; clearInterval(timer);
  const [m,s] = t.dur.split(':').map(Number);
  const total = m*60+s;
  document.getElementById('tot-time').textContent = t.dur;
  timer = setInterval(()=>{ prog=Math.min(prog+1,total); document.getElementById('progress').style.width=(prog/total*100)+'%'; document.getElementById('cur-time').textContent=Math.floor(prog/60)+':'+(prog%60).toString().padStart(2,'0'); if(prog>=total) nextTrack(); }, 1000);
}
function togglePlay() { playing=!playing; document.getElementById('play-btn').textContent=playing?'⏸':'▶'; if(playing&&current<0)playTrack(0); if(!playing)clearInterval(timer); else playTrack(current); }
function nextTrack() { playTrack((current+1)%TRACKS.length); }
function prevTrack() { playTrack((current-1+TRACKS.length)%TRACKS.length); }
function toggleLike() { liked=!liked; document.getElementById('like-btn').textContent=liked?'❤️':'♡'; }
function loadPlaylist(name) { document.querySelector('h3').textContent='Playlist: '+name; renderTracks(TRACKS); }
function seek(e) { const bar=e.currentTarget; const ratio=e.offsetX/bar.offsetWidth; if(current>=0){const [m,s]=TRACKS[current].dur.split(':').map(Number);prog=Math.round((m*60+s)*ratio);} }
function searchTracks(q) { renderTracks(TRACKS.filter(t=>t.title.toLowerCase().includes(q.toLowerCase())||t.artist.toLowerCase().includes(q.toLowerCase()))); }
</script>
</body></html>`;
  }

  // ─── WEATHER APP ─────────────────────────────────────────────────────────
  private buildWeatherApp(appName: string, _description: string, _features: string[], apis: APIMetadata[]): string {
    const cities = ['New York','London','Tokyo','Paris','Sydney','Dubai','Mumbai','Toronto'];
    const conditions = ['☀️ Sunny','🌤 Partly Cloudy','🌧 Rainy','⛅ Overcast','🌩 Thunderstorm','❄️ Snowy','🌬 Windy','🌈 Clear'];

    return `${this.commonHead(appName, `
      .weather-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:24px;}
      .city-btn{padding:8px 16px;background:var(--card);border:1px solid var(--border);border-radius:99px;color:var(--muted);font-size:12px;font-weight:600;transition:all var(--t);}
      .city-btn:hover,.city-btn.active{background:var(--accent);border-color:var(--accent);color:#fff;}
    `)}
<body>
  <div style="max-width:1100px;margin:0 auto;padding:24px;">
    <header style="display:flex;align-items:center;justify-content:space-between;margin-bottom:28px;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="font-size:28px;">🌤</span>
        <div><h1 style="font-size:22px;font-weight:900;">${appName}</h1><p style="font-size:12px;color:var(--muted);">Live weather powered by ${apis.map(a=>a.name).join(' & ')}</p></div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:10px 16px;">
        <span>🔍</span>
        <input id="city-search" placeholder="Search city..." oninput="filterCities(this.value)" style="background:none;border:none;color:var(--text);font-size:13px;width:160px;outline:none;">
      </div>
    </header>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:24px;" id="city-buttons">
      ${cities.map((c,i)=>`<button class="city-btn${i===0?' active':''}" onclick="selectCity('${c}',this)">${c}</button>`).join('')}
    </div>
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:20px;">
      <div>
        <div class="weather-card" style="background:linear-gradient(135deg,#1a3a5c,#0f2a4a);margin-bottom:20px;">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;">
            <div>
              <div style="font-size:14px;color:var(--muted);margin-bottom:4px;">Current Weather</div>
              <h2 id="current-city" style="font-size:32px;font-weight:900;">New York</h2>
              <div id="current-cond" style="font-size:18px;margin:8px 0;">☀️ Sunny</div>
              <div id="current-temp" style="font-size:72px;font-weight:900;line-height:1;">22°</div>
              <div style="font-size:14px;color:var(--muted);margin-top:8px;">Feels like <span id="feels">20°C</span></div>
            </div>
            <div style="text-align:right;">
              <div style="font-size:13px;color:var(--muted);margin-bottom:16px;">Updated just now</div>
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div style="font-size:13px;">💧 Humidity: <span id="hum">65%</span></div>
                <div style="font-size:13px;">💨 Wind: <span id="wind">12 km/h</span></div>
                <div style="font-size:13px;">👁 Visibility: <span id="vis">10 km</span></div>
                <div style="font-size:13px;">🔵 Pressure: <span id="pres">1013 hPa</span></div>
              </div>
            </div>
          </div>
        </div>
        <div class="weather-card" style="margin-bottom:20px;">
          <div style="font-size:14px;font-weight:700;margin-bottom:16px;">7-Day Forecast</div>
          <canvas id="forecast-chart" height="120"></canvas>
        </div>
        <div class="weather-card">
          <div style="font-size:14px;font-weight:700;margin-bottom:16px;">24-Hour Hourly</div>
          <div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;">
            ${Array.from({length:12},(_,i)=>{
              const h=(i*2)%24;
              const icons=['☀️','🌤','⛅','🌥','☁️','🌧','⛈','🌩','🌨','❄️','🌬','🌈'];
              return `<div style="flex-shrink:0;text-align:center;padding:12px 10px;background:rgba(255,255,255,.04);border-radius:var(--r);min-width:60px;"><div style="font-size:11px;color:var(--muted);margin-bottom:6px;">${h}:00</div><div style="font-size:20px;margin-bottom:6px;">${icons[i]}</div><div style="font-size:13px;font-weight:700;">${Math.round(15+Math.sin(i*.5)*8)}°</div></div>`;
            }).join('')}
          </div>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div class="weather-card">
          <div style="font-size:14px;font-weight:700;margin-bottom:16px;">Air Quality</div>
          <div style="font-size:48px;font-weight:900;color:var(--green);margin-bottom:4px;">42</div>
          <div style="font-size:13px;color:var(--green);font-weight:600;">Good</div>
          <div style="height:8px;background:linear-gradient(90deg,#10b981,#f59e0b,#ef4444);border-radius:4px;margin:12px 0;"></div>
          <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--muted);"><span>0</span><span>50</span><span>300</span></div>
        </div>
        <div class="weather-card">
          <div style="font-size:14px;font-weight:700;margin-bottom:16px;">Nearby Cities</div>
          ${['Boston','Philadelphia','Baltimore'].map(c=>`<div onclick="selectCity('${c}',null)" style="display:flex;justify-content:space-between;align-items:center;padding:10px;border-radius:8px;cursor:pointer;margin-bottom:6px;" onmouseover="this.style.background='rgba(255,255,255,.05)'" onmouseout="this.style.background=''"><span style="font-size:13px;font-weight:600;">${c}</span><div style="text-align:right;"><div style="font-size:14px;font-weight:700;">${Math.round(18+Math.random()*8)}°</div><div style="font-size:11px;color:var(--muted);">☀️</div></div></div>`).join('')}
        </div>
        <div class="weather-card">
          <div style="font-size:14px;font-weight:700;margin-bottom:12px;">UV Index</div>
          <div style="font-size:36px;font-weight:900;color:var(--yellow);">6</div>
          <div style="font-size:13px;color:var(--yellow);font-weight:600;">Moderate — Wear sunscreen</div>
        </div>
      </div>
    </div>
  </div>
<script>
const CITIES=['New York','London','Tokyo','Paris','Sydney','Dubai','Mumbai','Toronto'];
const CONDS=${JSON.stringify(conditions)};
function rand(a,b){return Math.round(a+Math.random()*(b-a));}
function selectCity(name,btn) {
  document.querySelectorAll('.city-btn').forEach(b=>b.classList.remove('active'));
  if(btn) btn.classList.add('active');
  document.getElementById('current-city').textContent=name;
  const t=rand(5,35);
  document.getElementById('current-temp').textContent=t+'°';
  document.getElementById('feels').textContent=(t-rand(1,3))+'°C';
  document.getElementById('current-cond').textContent=CONDS[rand(0,CONDS.length-1)];
  document.getElementById('hum').textContent=rand(30,90)+'%';
  document.getElementById('wind').textContent=rand(5,60)+' km/h';
  document.getElementById('vis').textContent=rand(2,20)+' km';
  document.getElementById('pres').textContent=rand(980,1030)+' hPa';
}
function filterCities(q) {
  document.querySelectorAll('.city-btn').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(q.toLowerCase())?'':'none');
}
// Chart
const ctx=document.getElementById('forecast-chart').getContext('2d');
new Chart(ctx,{type:'line',data:{labels:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],datasets:[{label:'High',data:[22,25,19,23,28,30,24],borderColor:'#f59e0b',backgroundColor:'rgba(245,158,11,.1)',tension:.4,fill:true},{label:'Low',data:[14,16,12,15,18,20,16],borderColor:'#6366f1',backgroundColor:'rgba(99,102,241,.1)',tension:.4,fill:true}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#94a3b8',font:{size:11}}}},scales:{x:{ticks:{color:'#94a3b8'},grid:{color:'rgba(255,255,255,.05)'}},y:{ticks:{color:'#94a3b8',callback:v=>v+'°'},grid:{color:'rgba(255,255,255,.05)'}}}}})
</script>
</body></html>`;
  }

  // ─── FINANCE APP (like a real trading platform) ───────────────────────────
  private buildFinanceApp(appName: string, _description: string, _features: string[], _apis: APIMetadata[]): string {
    const stocks = [
      {sym:'AAPL',name:'Apple Inc.',price:189.5,chg:1.24,pct:0.66},
      {sym:'GOOG',name:'Alphabet Inc.',price:141.8,chg:-0.92,pct:-0.64},
      {sym:'MSFT',name:'Microsoft Corp.',price:378.2,chg:2.14,pct:0.57},
      {sym:'TSLA',name:'Tesla Inc.',price:248.6,chg:-4.28,pct:-1.69},
      {sym:'AMZN',name:'Amazon.com',price:186.4,chg:0.87,pct:0.47},
      {sym:'NVDA',name:'Nvidia Corp.',price:875.3,chg:12.4,pct:1.44},
    ];
    return `${this.commonHead(appName, `
      .ticker{display:flex;gap:20px;overflow:hidden;white-space:nowrap;padding:8px 0;border-bottom:1px solid var(--border);}
      .ticker-item{display:flex;gap:8px;font-size:12px;font-weight:600;}
      .pos{color:#10b981;} .neg{color:#ef4444;}
      .stock-row{display:flex;align-items:center;gap:12px;padding:12px 16px;border-radius:var(--r);cursor:pointer;transition:background var(--t);}
      .stock-row:hover{background:rgba(255,255,255,.04);}
    `)}
<body>
<div style="display:flex;height:100vh;">
<!-- Left Panel -->
<aside style="width:320px;background:var(--bg2);border-right:1px solid var(--border);display:flex;flex-direction:column;">
  <div style="padding:16px 20px;border-bottom:1px solid var(--border);">
    <h2 style="font-size:18px;font-weight:800;margin-bottom:12px;">📈 ${appName}</h2>
    <div style="display:flex;gap:8px;">
      <button onclick="setTab('watchlist')" id="tab-watch" style="flex:1;padding:8px;background:var(--accent);border:none;border-radius:var(--r);color:#fff;font-size:12px;font-weight:700;">Watchlist</button>
      <button onclick="setTab('portfolio')" id="tab-port" style="flex:1;padding:8px;background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:var(--r);color:var(--muted);font-size:12px;font-weight:700;">Portfolio</button>
    </div>
  </div>
  <div style="padding:12px;">
    <div style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.04);border-radius:var(--r);padding:8px 12px;margin-bottom:12px;">
      <span>🔍</span><input placeholder="Search stocks..." oninput="filterStocks(this.value)" style="background:none;border:none;color:var(--text);font-size:13px;flex:1;outline:none;">
    </div>
    <div id="stock-list">${stocks.map((s,i)=>`<div class="stock-row" onclick="showStock('${s.sym}')">
      <div style="width:36px;height:36px;background:linear-gradient(135deg,hsl(${i*50},60%,40%),hsl(${i*50+40},55%,30%));border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:800;color:#fff;flex-shrink:0;">${s.sym.substring(0,2)}</div>
      <div style="flex:1;"><div style="font-size:13px;font-weight:700;">${s.sym}</div><div style="font-size:11px;color:var(--muted);">${s.name}</div></div>
      <div style="text-align:right;"><div style="font-size:14px;font-weight:700;">$${s.price}</div><div class="${s.chg>=0?'pos':'neg'}" style="font-size:11px;font-weight:600;">${s.chg>=0?'+':''}${s.pct}%</div></div>
    </div>`).join('')}</div>
  </div>
</aside>
<!-- Main -->
<main style="flex:1;display:flex;flex-direction:column;overflow:hidden;">
  <div class="ticker" id="ticker">
    ${stocks.concat(stocks).map(s=>`<span class="ticker-item">${s.sym} <span class="${s.chg>=0?'pos':'neg'}">$${s.price} ${s.chg>=0?'+':''}${s.pct}%</span></span>`).join('')}
  </div>
  <div style="flex:1;overflow-y:auto;padding:24px;">
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:20px;">
      <div>
        <h2 id="stock-name" style="font-size:26px;font-weight:900;">Apple Inc. <span style="font-size:14px;color:var(--muted);">AAPL</span></h2>
        <div style="display:flex;align-items:baseline;gap:12px;margin-top:4px;">
          <span id="stock-price" style="font-size:36px;font-weight:900;">$189.50</span>
          <span id="stock-chg" class="pos" style="font-size:16px;font-weight:700;">+$1.24 (+0.66%)</span>
        </div>
      </div>
      <div style="display:flex;gap:8px;">
        <button style="padding:10px 20px;background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.3);color:#10b981;border-radius:var(--r);font-weight:700;font-size:13px;">Buy</button>
        <button style="padding:10px 20px;background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.3);color:#ef4444;border-radius:var(--r);font-weight:700;font-size:13px;">Sell</button>
      </div>
    </div>
    <div style="display:flex;gap:8px;margin-bottom:16px;">
      ${['1D','1W','1M','3M','1Y','ALL'].map(t=>`<button onclick="setPeriod('${t}',this)" style="padding:6px 14px;background:rgba(255,255,255,.05);border:1px solid var(--border);border-radius:var(--r);color:var(--muted);font-size:12px;font-weight:700;transition:all var(--t);" onmouseover="this.style.color='#fff'" onmouseout="if(!this.classList.contains('active')) this.style.color='var(--muted)'">${t}</button>`).join('')}
    </div>
    <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;margin-bottom:20px;height:280px;">
      <canvas id="stock-chart"></canvas>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin-bottom:20px;">
      ${[['Open','$188.26'],['High','$191.02'],['Low','$187.50'],['Volume','52.3M'],['Mkt Cap','$2.91T'],['P/E Ratio','31.2'],['52W High','$199.62'],['52W Low','$124.17']].map(([l,v])=>`<div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r);padding:14px;"><div style="font-size:11px;color:var(--muted);margin-bottom:4px;">${l}</div><div style="font-size:15px;font-weight:700;">${v}</div></div>`).join('')}
    </div>
    <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;">
      <div style="font-size:14px;font-weight:700;margin-bottom:16px;">Market Overview</div>
      <canvas id="market-chart" height="120"></canvas>
    </div>
  </div>
</main>
</div>
<script>
const STOCKS=${JSON.stringify(stocks)};
let chartInst, selSym='AAPL';
function genData(pts,base,vol){return Array.from({length:pts},(_,i)=>{base+=( Math.random()-.48)*vol;return +base.toFixed(2);});}
function drawChart(){
  if(chartInst) chartInst.destroy();
  const d=genData(60,180,2);
  const up=d[d.length-1]>=d[0];
  const ctx=document.getElementById('stock-chart').getContext('2d');
  chartInst=new Chart(ctx,{type:'line',data:{labels:Array.from({length:60},(_,i)=>''),datasets:[{data:d,borderColor:up?'#10b981':'#ef4444',backgroundColor:up?'rgba(16,185,129,.08)':'rgba(239,68,68,.08)',borderWidth:2,pointRadius:0,fill:true,tension:.3}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{display:false},y:{ticks:{color:'#94a3b8',callback:v=>'$'+v},grid:{color:'rgba(255,255,255,.04)'}}}}});
}
function showStock(sym){
  const s=STOCKS.find(x=>x.sym===sym)||STOCKS[0]; selSym=sym;
  document.getElementById('stock-name').innerHTML=s.name+' <span style="font-size:14px;color:var(--muted);">'+s.sym+'</span>';
  document.getElementById('stock-price').textContent='$'+s.price;
  const chgEl=document.getElementById('stock-chg');
  chgEl.textContent=(s.chg>=0?'+$':'-$')+Math.abs(s.chg).toFixed(2)+' ('+(s.chg>=0?'+':'')+s.pct+'%)';
  chgEl.className=s.chg>=0?'pos':'neg';
  drawChart();
}
function setTab(t){}
function setPeriod(p,btn){document.querySelectorAll('[onclick^=setPeriod]').forEach(b=>b.style.background='rgba(255,255,255,.05)');btn.style.background='var(--accent)';btn.style.color='#fff';drawChart();}
function filterStocks(q){document.querySelectorAll('.stock-row').forEach((r,i)=>{r.style.display=STOCKS[i].sym.toLowerCase().includes(q.toLowerCase())||STOCKS[i].name.toLowerCase().includes(q.toLowerCase())?'flex':'none';});}
showStock('AAPL');
new Chart(document.getElementById('market-chart').getContext('2d'),{type:'bar',data:{labels:['S&P 500','NASDAQ','DOW','Russell'],datasets:[{data:[0.8,-0.3,0.5,-1.1],backgroundColor:d=>d.raw>=0?'rgba(16,185,129,.6)':'rgba(239,68,68,.6)',borderRadius:4}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{x:{ticks:{color:'#94a3b8'},grid:{display:false}},y:{ticks:{color:'#94a3b8',callback:v=>v+'%'},grid:{color:'rgba(255,255,255,.04)'}}}}})
</script>
</body></html>`;
  }

  // ─── NEWS APP ─────────────────────────────────────────────────────────────
  private buildNewsApp(appName: string, description: string, features: string[], apis: APIMetadata[]): string {
    const articles = [
      {tag:'Breaking',title:`${appName} Launches Revolutionary ${apis[0]?.name||'API'} Integration`,time:'2 min ago',img:'📰',reads:'12.4K'},
      {tag:'Technology',title:`How ${apis.map(a=>a.name).join(' and ')} Are Changing the Industry`,time:'18 min ago',img:'💻',reads:'8.1K'},
      {tag:'Analysis',title:`Deep Dive: ${description.substring(0,60)}...`,time:'1 hr ago',img:'📊',reads:'5.6K'},
      {tag:'Markets',title:'Global Tech Stocks Surge Amid AI Boom',time:'2 hr ago',img:'📈',reads:'22.3K'},
      {tag:'Innovation',title:`${features[0]||'New Feature'} — What This Means for Users`,time:'3 hr ago',img:'🚀',reads:'9.7K'},
      {tag:'World',title:'International Summit Focuses on Digital Transformation',time:'5 hr ago',img:'🌍',reads:'4.2K'},
      {tag:'Science',title:'Researchers Discover New AI Capabilities in Language Models',time:'6 hr ago',img:'🔬',reads:'16.8K'},
      {tag:'Business',title:'Startups Leveraging Multiple APIs See 3x Growth',time:'8 hr ago',img:'💼',reads:'7.3K'},
    ];
    const cats = ['All','Technology','Business','Science','Markets','World','Innovation'];

    return `${this.commonHead(appName, `
      .article-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;cursor:pointer;transition:all var(--t);}
      .article-card:hover{border-color:var(--accent);transform:translateY(-2px);}
      .cat-btn{padding:7px 16px;background:var(--card);border:1px solid var(--border);border-radius:99px;color:var(--muted);font-size:12px;font-weight:600;transition:all var(--t);}
      .cat-btn:hover,.cat-btn.active{background:var(--accent);border-color:var(--accent);color:#fff;}
    `)}
<body style="min-height:100vh;">
  <header style="position:sticky;top:0;background:rgba(10,14,26,.92);backdrop-filter:blur(16px);border-bottom:1px solid var(--border);z-index:50;">
    <div style="max-width:1200px;margin:0 auto;padding:16px 24px;display:flex;align-items:center;justify-content:space-between;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span style="font-size:24px;">📰</span>
        <h1 style="font-size:20px;font-weight:900;">${appName}</h1>
        <span style="padding:3px 10px;background:rgba(239,68,68,.15);border:1px solid rgba(239,68,68,.3);color:#ef4444;border-radius:99px;font-size:10px;font-weight:800;letter-spacing:.08em;">● LIVE</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:9px 14px;">
        <span>🔍</span><input placeholder="Search news..." oninput="searchNews(this.value)" style="background:none;border:none;color:var(--text);font-size:13px;width:200px;outline:none;">
      </div>
    </div>
    <div style="max-width:1200px;margin:0 auto;padding:8px 24px;display:flex;gap:8px;overflow-x:auto;">
      ${cats.map((c,i)=>`<button class="cat-btn${i===0?' active':''}" onclick="filterCat('${c}',this)">${c}</button>`).join('')}
    </div>
  </header>
  <div style="max-width:1200px;margin:0 auto;padding:24px;">
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:24px;">
      <div>
        <div id="featured" style="background:linear-gradient(135deg,rgba(99,102,241,.15),rgba(168,85,247,.1));border:1px solid rgba(99,102,241,.2);border-radius:var(--r2);padding:32px;margin-bottom:24px;cursor:pointer;" onclick="openArticle(0)">
          <span style="background:var(--accent);color:#fff;padding:4px 12px;border-radius:99px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.08em;">Featured</span>
          <h2 style="font-size:26px;font-weight:900;margin:16px 0 8px;line-height:1.3;">${articles[0].title}</h2>
          <p style="color:var(--muted);font-size:14px;line-height:1.6;margin-bottom:16px;">${description}</p>
          <div style="display:flex;align-items:center;gap:16px;font-size:12px;color:var(--dim);">
            <span>⏱ ${articles[0].time}</span><span>👁 ${articles[0].reads} reads</span>
            <div style="margin-left:auto;">${this.apiPills(apis)}</div>
          </div>
        </div>
        <div id="article-list" style="display:flex;flex-direction:column;gap:14px;"></div>
      </div>
      <div style="display:flex;flex-direction:column;gap:16px;">
        <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;">
          <div style="font-size:14px;font-weight:700;margin-bottom:12px;">📊 Trending</div>
          ${articles.slice(0,5).map((a,i)=>`<div onclick="openArticle(${i})" style="display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border);cursor:pointer;" onmouseover="this.style.color='var(--accent2)'" onmouseout="this.style.color=''"><span style="font-size:20px;font-weight:900;color:rgba(255,255,255,.15);">${i+1}</span><div><div style="font-size:13px;font-weight:600;line-height:1.4;margin-bottom:3px;">${a.title.substring(0,55)}...</div><div style="font-size:11px;color:var(--dim);">${a.reads} reads</div></div></div>`).join('')}
        </div>
        <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;">
          <div style="font-size:14px;font-weight:700;margin-bottom:4px;">📬 Newsletter</div>
          <div style="font-size:12px;color:var(--muted);margin-bottom:14px;">Get top stories delivered daily</div>
          <input placeholder="Your email" style="width:100%;padding:10px;background:rgba(255,255,255,.05);border:1px solid var(--border);border-radius:var(--r);color:var(--text);font-size:13px;margin-bottom:8px;outline:none;">
          <button style="width:100%;padding:10px;background:var(--accent);border:none;border-radius:var(--r);color:#fff;font-weight:700;font-size:13px;">Subscribe</button>
        </div>
      </div>
    </div>
  </div>
<script>
const ARTICLES=${JSON.stringify(articles)};
function renderArticles(list){
  var html='';
  list.slice(1).forEach(function(a,i){
    html+='<div class="article-card" onclick="openArticle('+(i+1)+')">' +
      '<div style="display:flex;gap:16px;align-items:flex-start;">' +
      '<span style="font-size:32px;flex-shrink:0;">'+a.img+'</span>' +
      '<div style="flex:1;"><div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;">' +
      '<span style="background:rgba(99,102,241,.12);color:var(--accent2);padding:3px 10px;border-radius:99px;font-size:10px;font-weight:700;">'+a.tag+'</span></div>' +
      '<h3 style="font-size:16px;font-weight:700;margin-bottom:6px;line-height:1.4;">'+a.title+'</h3>' +
      '<div style="font-size:12px;color:var(--dim);display:flex;gap:12px;"><span>'+a.time+'</span><span>'+a.reads+' reads</span></div>' +
      '</div></div></div>';
  });
  document.getElementById('article-list').innerHTML=html;
}
function filterCat(cat,btn){document.querySelectorAll('.cat-btn').forEach(function(b){b.classList.remove('active');});btn.classList.add('active');renderArticles(cat==='All'?ARTICLES:ARTICLES.filter(function(a){return a.tag===cat;}));}
function searchNews(q){renderArticles(ARTICLES.filter(function(a){return a.title.toLowerCase().includes(q.toLowerCase());}));}
function openArticle(i){alert('Reading: '+ARTICLES[i].title);}
renderArticles(ARTICLES);
</script>
</body></html>`;
  }

  // ─── ECOMMERCE APP ────────────────────────────────────────────────────────
  private buildEcommerceApp(appName: string, description: string, _features: string[], apis: APIMetadata[]): string {
    const products=[
      {name:'AI Pro Subscription',price:29.99,orig:59.99,rating:4.8,reviews:2847,tag:'Best Seller',emoji:'⭐'},
      {name:`${apis[0]?.name||'API'} Integration Kit`,price:79,orig:120,rating:4.6,reviews:1203,tag:'Hot',emoji:'🔥'},
      {name:'Developer Bundle',price:149,orig:299,rating:4.9,reviews:567,tag:'Deal',emoji:'💎'},
      {name:'Analytics Dashboard',price:49,orig:89,rating:4.7,reviews:3421,tag:'Popular',emoji:'📊'},
      {name:'Premium Support',price:99,orig:149,rating:4.5,reviews:892,tag:'New',emoji:'🚀'},
      {name:'Enterprise License',price:499,orig:799,rating:5.0,reviews:234,tag:'Pro',emoji:'🏆'},
    ];
    return `${this.commonHead(appName, `
      .prod-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);overflow:hidden;cursor:pointer;transition:all var(--t);}
      .prod-card:hover{border-color:var(--accent);transform:translateY(-4px);box-shadow:0 12px 32px rgba(99,102,241,.15);}
      .btn-cart{width:100%;padding:10px;background:var(--accent);border:none;border-radius:var(--r);color:#fff;font-weight:700;font-size:13px;transition:all var(--t);}
      .btn-cart:hover{background:#4f46e5;}
    `)}
<body>
  <header style="background:var(--bg2);border-bottom:1px solid var(--border);position:sticky;top:0;z-index:50;">
    <div style="max-width:1200px;margin:0 auto;padding:14px 24px;display:flex;align-items:center;gap:16px;">
      <span style="font-size:22px;">🛍️</span>
      <h1 style="font-size:18px;font-weight:900;flex:1;">${appName}</h1>
      <div style="display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.05);border:1px solid var(--border);border-radius:var(--r2);padding:9px 14px;flex:1;max-width:380px;">
        <span>🔍</span><input id="search" placeholder="Search products..." oninput="filterProducts(this.value)" style="background:none;border:none;color:var(--text);font-size:13px;flex:1;outline:none;">
      </div>
      <div style="display:flex;gap:8px;">
        <button style="padding:8px 16px;background:rgba(255,255,255,.06);border:1px solid var(--border);border-radius:var(--r);color:var(--text);font-size:13px;font-weight:600;position:relative;">🛒 Cart <span id="cart-count" style="position:absolute;top:-4px;right:-4px;background:var(--red);color:#fff;font-size:10px;font-weight:800;border-radius:99px;width:18px;height:18px;display:flex;align-items:center;justify-content:center;">0</span></button>
      </div>
    </div>
  </header>
  <div style="max-width:1200px;margin:0 auto;padding:24px;">
    <div style="background:linear-gradient(135deg,rgba(99,102,241,.1),rgba(168,85,247,.08));border:1px solid rgba(99,102,241,.2);border-radius:var(--r2);padding:40px;margin-bottom:28px;display:flex;align-items:center;justify-content:space-between;">
      <div><h2 style="font-size:32px;font-weight:900;margin-bottom:8px;">Summer Sale 🎉</h2><p style="color:var(--muted);font-size:15px;margin-bottom:16px;">${description}</p><button onclick="filterProducts('')" style="padding:12px 24px;background:linear-gradient(135deg,var(--accent),#7c3aed);border:none;border-radius:var(--r);color:#fff;font-weight:700;">Shop Now →</button></div>
      <div style="font-size:80px;">🛍️</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:20px;">
      ${['All','Best Seller','Hot','Deal','Popular','New','Pro'].map((c,i)=>`<button onclick="filterCat('${c}',this)" style="padding:6px 16px;background:${i===0?'var(--accent)':'var(--card)'};border:1px solid ${i===0?'var(--accent)':'var(--border)'};border-radius:99px;color:${i===0?'#fff':'var(--muted)'};font-size:12px;font-weight:600;transition:all var(--t);">${c}</button>`).join('')}
    </div>
    <div id="product-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;"></div>
  </div>
<script>
const PRODUCTS=${JSON.stringify(products)};
let cartCount=0;
function renderProducts(list){
  document.getElementById('product-grid').innerHTML=list.map(function(p,i){return '<div class="prod-card"><div style="height:160px;background:linear-gradient(135deg,hsl('+(i*55)+',50%,20%),hsl('+(i*55+50)+',45%,15%));display:flex;align-items:center;justify-content:center;font-size:56px;">'+p.emoji+'</div><div style="padding:16px;"><div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span style="background:rgba(245,158,11,.15);color:var(--yellow);padding:3px 8px;border-radius:6px;font-size:10px;font-weight:700;">'+p.tag+'</span><div style="font-size:12px;color:var(--yellow);">&#9733; '+p.rating+' ('+p.reviews.toLocaleString()+')</div></div><h3 style="font-size:15px;font-weight:700;margin-bottom:8px;">'+p.name+'</h3><div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;"><span style="font-size:20px;font-weight:900;">$'+p.price+'</span><span style="font-size:13px;color:var(--dim);text-decoration:line-through;">$'+p.orig+'</span><span style="font-size:11px;color:var(--green);font-weight:700;">-'+Math.round((1-p.price/p.orig)*100)+'%</span></div><button class="btn-cart" onclick="addToCart(event,\''+p.name+'\')">Add to Cart &#x1F6D2;</button></div></div>';}).join('');
}
function addToCart(e,name){e.stopPropagation();cartCount++;document.getElementById('cart-count').textContent=cartCount;e.target.textContent='✓ Added!';e.target.style.background='#10b981';setTimeout(()=>{e.target.textContent='Add to Cart 🛒';e.target.style.background='var(--accent)';},1500);}
function filterProducts(q){renderProducts(PRODUCTS.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())));}
function filterCat(cat,btn){document.querySelectorAll('[onclick^=filterCat]').forEach(b=>{b.style.background='var(--card)';b.style.borderColor='var(--border)';b.style.color='var(--muted)';});btn.style.background='var(--accent)';btn.style.borderColor='var(--accent)';btn.style.color='#fff';renderProducts(cat==='All'?PRODUCTS:PRODUCTS.filter(p=>p.tag===cat));}
renderProducts(PRODUCTS);
</script>
</body></html>`;
  }

  // ─── SOCIAL APP ──────────────────────────────────────────────────────────
  private buildSocialApp(appName: string, description: string, features: string[], apis: APIMetadata[]): string {
    const posts = [
      {user:'Alex Chen',handle:'@alexdev',avatar:'👨‍💻',time:'2m',likes:142,comments:28,content:`Just integrated ${apis[0]?.name||'an API'} into ${appName} — the results are incredible! ${description.substring(0,80)}`,img:false},
      {user:'Priya Sharma',handle:'@priyatech',avatar:'👩‍💼',time:'15m',likes:387,comments:56,content:`🚀 Excited to share my experience with ${appName}! ${features[0]||'Amazing features'}. This is the future of productivity!`,img:true},
      {user:'Marcus Williams',handle:'@mwilliams',avatar:'🧑‍🎨',time:'1h',likes:891,comments:123,content:`Built something amazing using ${apis.map(a=>a.name).join(' + ')} today. Check out this workflow: ${features.slice(0,2).join(' → ')}`,img:false},
      {user:'Sarah Kim',handle:'@sarahbuilds',avatar:'👩‍🔬',time:'3h',likes:2140,comments:341,content:`Thread 🧵: How I used ${appName} to 10x my productivity\n\n1/ Start with ${features[0]||'the basics'}\n2/ Then integrate ${apis[0]?.name||'the API'}\n3/ Finally automate everything`,img:false},
    ];
    return `${this.commonHead(appName, `
      .post-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;transition:border-color var(--t);}
      .post-card:hover{border-color:rgba(99,102,241,.3);}
      .action-btn{display:flex;align-items:center;gap:6px;padding:6px 14px;background:none;border:none;color:var(--muted);font-size:13px;font-weight:600;border-radius:var(--r);transition:all var(--t);}
      .action-btn:hover{background:rgba(99,102,241,.1);color:var(--accent2);}
    `)}
<body style="display:flex;">
<!-- Sidebar -->
<aside style="width:280px;padding:16px;position:fixed;height:100vh;overflow-y:auto;">
  <div style="margin-bottom:24px;display:flex;align-items:center;gap:10px;"><span style="font-size:24px;">🌐</span><h1 style="font-size:20px;font-weight:900;">${appName}</h1></div>
  <nav style="display:flex;flex-direction:column;gap:2px;margin-bottom:24px;">
    ${[['🏠','Home'],['🔍','Explore'],['🔔','Notifications'],['✉️','Messages'],['👤','Profile'],['⭐','Bookmarks']].map(([i,l])=>`<a href="#" style="display:flex;align-items:center;gap:14px;padding:12px 14px;border-radius:99px;color:var(--text);text-decoration:none;font-size:17px;font-weight:600;transition:background var(--t);" onmouseover="this.style.background='rgba(255,255,255,.05)'" onmouseout="this.style.background=''"><span>${i}</span>${l}</a>`).join('')}
  </nav>
  <button style="width:100%;padding:14px;background:linear-gradient(135deg,var(--accent),#7c3aed);border:none;border-radius:99px;color:#fff;font-size:16px;font-weight:800;">Post</button>
  <div style="margin-top:24px;display:flex;align-items:center;gap:10px;padding:10px;border-radius:var(--r);"><div style="width:40px;height:40px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:50%;display:flex;align-items:center;justify-content:center;">👤</div><div><div style="font-size:14px;font-weight:700;">You</div><div style="font-size:12px;color:var(--muted);">@yourhandle</div></div></div>
</aside>
<!-- Feed -->
<main style="margin-left:280px;flex:1;border-left:1px solid var(--border);border-right:1px solid var(--border);min-height:100vh;max-width:600px;">
  <div style="position:sticky;top:0;background:rgba(10,14,26,.88);backdrop-filter:blur(16px);padding:16px 20px;border-bottom:1px solid var(--border);">
    <div style="display:flex;gap:24px;">
      <button style="flex:1;padding:12px;background:none;border:none;border-bottom:2px solid var(--accent);color:var(--text);font-weight:700;font-size:14px;">For You</button>
      <button style="flex:1;padding:12px;background:none;border:none;border-bottom:2px solid transparent;color:var(--muted);font-weight:700;font-size:14px;">Following</button>
    </div>
  </div>
  <!-- Compose -->
  <div style="padding:16px 20px;border-bottom:1px solid var(--border);display:flex;gap:12px;">
    <div style="width:44px;height:44px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center;">👤</div>
    <div style="flex:1;"><textarea placeholder="What's happening?" id="compose" style="width:100%;background:none;border:none;color:var(--text);font-size:17px;resize:none;outline:none;min-height:60px;font-family:inherit;"></textarea><div style="display:flex;justify-content:flex-end;"><button onclick="postTweet()" style="padding:9px 20px;background:var(--accent);border:none;border-radius:99px;color:#fff;font-weight:700;">Post</button></div></div>
  </div>
  <div id="feed" style="display:flex;flex-direction:column;"></div>
</main>
<!-- Right sidebar -->
<aside style="width:340px;padding:16px;position:sticky;top:0;height:100vh;overflow-y:auto;">
  <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:16px;margin-bottom:16px;">
    <div style="font-size:16px;font-weight:800;margin-bottom:12px;">🔥 Trending</div>
    ${features.map((f,i)=>`<div style="padding:10px 0;border-bottom:1px solid var(--border);"><div style="font-size:11px;color:var(--dim);">#${i+1} trending</div><div style="font-size:14px;font-weight:700;">${f.split(' ').slice(0,4).join('')}</div><div style="font-size:12px;color:var(--dim);">${Math.round(1+Math.random()*50)}K posts</div></div>`).join('')}
  </div>
  <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:16px;">
    <div style="font-size:16px;font-weight:800;margin-bottom:12px;">Who to follow</div>
    ${apis.map(a=>`<div style="display:flex;align-items:center;gap:10px;padding:8px 0;"><div style="width:40px;height:40px;background:linear-gradient(135deg,#6366f1,#a855f7);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:16px;">🤖</div><div style="flex:1;"><div style="font-size:13px;font-weight:700;">${a.name}</div><div style="font-size:11px;color:var(--muted);">@${this.sanitizeFileName(a.name)}</div></div><button onclick="this.textContent=this.textContent==='Following'?'Follow':'Following';this.style.background=this.textContent==='Following'?'transparent':'var(--accent)';this.style.color=this.textContent==='Following'?'var(--text)':'#fff';" style="padding:6px 14px;background:var(--accent);border:1px solid var(--accent);border-radius:99px;color:#fff;font-size:12px;font-weight:700;">Follow</button></div>`).join('')}
  </div>
</aside>
<script>
const POSTS=${JSON.stringify(posts)};
let likes={};
function renderFeed(list){
  document.getElementById('feed').innerHTML=list.map(function(p,i){return '<div class="post-card" style="margin:0;border-radius:0;border-left:none;border-right:none;"><div style="display:flex;gap:12px;"><div style="font-size:36px;flex-shrink:0;">'+p.avatar+'</div><div style="flex:1;"><div style="display:flex;gap:8px;align-items:center;margin-bottom:4px;"><strong style="font-size:14px;">'+p.user+'</strong><span style="font-size:13px;color:var(--muted);">'+p.handle+' &middot; '+p.time+'</span></div><div style="font-size:14px;line-height:1.6;margin-bottom:'+(p.img?12:0)+'px;white-space:pre-wrap;">'+p.content+'</div>'+(p.img?'<div style="border-radius:var(--r);overflow:hidden;height:180px;background:linear-gradient(135deg,hsl('+(i*70)+',45%,20%),hsl('+(i*70+60)+',40%,15%));display:flex;align-items:center;justify-content:center;font-size:48px;margin-top:8px;">'+["📊","🚀","💡","⭐"][i%4]+'</div>':'')+'<div style="display:flex;gap:4px;margin-top:12px;"><button class="action-btn" onclick="toggleLike('+i+',this)">&#9825; <span id="likes-'+i+'">'+(likes[i]||p.likes).toLocaleString()+'</span></button><button class="action-btn">&#128172; '+p.comments+'</button><button class="action-btn">&#128257;</button><button class="action-btn">&#128228;</button></div></div></div></div>';}).join('');
}
function toggleLike(i,btn){
  likes[i]=(likes[i]||POSTS[i].likes)+(btn.textContent.startsWith('❤')?-1:1);
  btn.querySelector('span').textContent=likes[i].toLocaleString();
  btn.textContent=(btn.textContent.startsWith('❤')?'♡':'❤️')+' ';
  btn.appendChild(Object.assign(document.createElement('span'),{textContent:likes[i].toLocaleString(),id:'likes-'+i}));
}
function postTweet(){
  const t=document.getElementById('compose').value.trim();
  if(!t)return;
  POSTS.unshift({user:'You',handle:'@yourhandle',avatar:'👤',time:'now',likes:0,comments:0,content:t,img:false});
  renderFeed(POSTS);
  document.getElementById('compose').value='';
}
renderFeed(POSTS);
</script>
</body></html>`;
  }

  // ─── HEALTH APP ──────────────────────────────────────────────────────────
  private buildHealthApp(appName: string, description: string, features: string[], apis: APIMetadata[]): string {
    return this.buildAnalyticsApp(appName, description, features, apis); // Use analytics with health data
  }

  // ─── ANALYTICS DASHBOARD ─────────────────────────────────────────────────
  private buildAnalyticsApp(appName: string, description: string, features: string[], apis: APIMetadata[]): string {
    return this.buildDashboardApp(appName, description, features, apis, description);
  }

  // ─── GENERIC DASHBOARD ───────────────────────────────────────────────────
  private buildDashboardApp(appName: string, _description: string, _features: string[], apis: APIMetadata[], _rationale: string): string {
    const kpis = [
      {label:'Total Users',value:'124.8K',delta:'+12.4%',up:true,icon:'👥'},
      {label:'Revenue',value:'$48.2K',delta:'+8.7%',up:true,icon:'💰'},
      {label:'API Calls',value:'3.2M',delta:'+24.1%',up:true,icon:'🔌'},
      {label:'Uptime',value:'99.97%',delta:'-0.01%',up:false,icon:'⚡'},
    ];
    const tableData = apis.map((api, i) => ({
      name: api.name, status: 'Active', calls: `${(12+i*7).toFixed(0)}K`, latency: `${48+i*12}ms`, uptime: `99.${9-i}%`,
    }));

    return `${this.commonHead(appName, `
      .kpi-card{background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:24px;transition:all var(--t);}
      .kpi-card:hover{border-color:var(--accent);transform:translateY(-2px);}
      .nav-link{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--r);color:var(--muted);text-decoration:none;font-size:13px;font-weight:600;transition:all var(--t);}
      .nav-link:hover,.nav-link.active{background:rgba(99,102,241,.12);color:var(--accent2);}
    `)}
<body style="display:flex;">
<aside style="width:240px;background:var(--bg2);border-right:1px solid var(--border);height:100vh;position:fixed;display:flex;flex-direction:column;padding:16px;">
  <div style="display:flex;align-items:center;gap:10px;margin-bottom:24px;padding:8px 4px;">
    <div style="width:32px;height:32px;background:linear-gradient(135deg,var(--accent),#a855f7);border-radius:8px;display:flex;align-items:center;justify-content:center;">⚡</div>
    <span style="font-weight:900;font-size:15px;">${appName}</span>
  </div>
  <nav style="flex:1;display:flex;flex-direction:column;gap:2px;">
    ${[['📊','Overview'],['🔌','API Status'],['📈','Analytics'],['👥','Users'],['⚙️','Settings']].map(([ic,lb],i)=>`<a href="#" class="nav-link${i===0?' active':''}" onclick="setNav(this,'${lb}')">${ic} ${lb}</a>`).join('')}
  </nav>
  <div style="border-top:1px solid var(--border);padding-top:14px;">
    <div style="font-size:11px;color:var(--dim);margin-bottom:10px;text-transform:uppercase;letter-spacing:.06em;">Integrated APIs</div>
    ${apis.map(a=>`<div style="display:flex;align-items:center;gap:8px;padding:6px 0;"><span style="width:6px;height:6px;background:var(--green);border-radius:50%;flex-shrink:0;"></span><span style="font-size:12px;color:var(--muted);">${a.name}</span></div>`).join('')}
  </div>
</aside>
<main style="margin-left:240px;flex:1;min-height:100vh;">
  <header style="position:sticky;top:0;background:rgba(10,14,26,.88);backdrop-filter:blur(12px);border-bottom:1px solid var(--border);padding:14px 28px;display:flex;align-items:center;justify-content:space-between;z-index:10;">
    <h2 id="page-head" style="font-size:18px;font-weight:800;">Overview</h2>
    <div style="display:flex;align-items:center;gap:12px;">
      <div style="display:flex;align-items:center;gap:8px;background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:8px 14px;">
        <span>🔍</span><input placeholder="Search..." style="background:none;border:none;color:var(--text);font-size:13px;width:180px;outline:none;">
      </div>
      <div style="display:flex;align-items:center;gap:6px;padding:7px 14px;background:rgba(16,185,129,.1);border:1px solid rgba(16,185,129,.25);border-radius:99px;">
        <span style="width:7px;height:7px;background:var(--green);border-radius:50%;animation:pulse 2s infinite;"></span>
        <span style="font-size:12px;font-weight:700;color:var(--green);">All Systems Operational</span>
      </div>
    </div>
  </header>
  <div style="padding:28px;">
    <!-- KPI Cards -->
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:16px;margin-bottom:24px;">
      ${kpis.map(k=>`<div class="kpi-card"><div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:16px;"><div style="font-size:12px;color:var(--muted);font-weight:600;">${k.label}</div><span style="font-size:22px;">${k.icon}</span></div><div style="font-size:28px;font-weight:900;margin-bottom:6px;">${k.value}</div><div style="font-size:12px;color:${k.up?'#10b981':'#ef4444'};font-weight:600;">${k.delta} vs last month</div></div>`).join('')}
    </div>
    <!-- Charts -->
    <div style="display:grid;grid-template-columns:2fr 1fr;gap:16px;margin-bottom:24px;">
      <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;">
          <div style="font-size:14px;font-weight:700;">API Activity (30 days)</div>
          <div style="display:flex;gap:6px;">${['1D','7D','30D','90D'].map((p,i)=>`<button onclick="updateChart('${p}',this)" style="padding:4px 10px;background:${i===2?'var(--accent)':'rgba(255,255,255,.05)'};border:1px solid ${i===2?'var(--accent)':'var(--border)'};border-radius:6px;color:${i===2?'#fff':'var(--muted)'};font-size:11px;font-weight:600;">${p}</button>`).join('')}</div>
        </div>
        <canvas id="main-chart" height="200"></canvas>
      </div>
      <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);padding:20px;">
        <div style="font-size:14px;font-weight:700;margin-bottom:16px;">API Distribution</div>
        <canvas id="pie-chart" height="200"></canvas>
      </div>
    </div>
    <!-- Table -->
    <div style="background:var(--card);border:1px solid var(--border);border-radius:var(--r2);overflow:hidden;">
      <div style="padding:16px 20px;border-bottom:1px solid var(--border);display:flex;align-items:center;justify-content:space-between;">
        <div style="font-size:14px;font-weight:700;">API Integration Status</div>
        <button style="padding:7px 14px;background:var(--accent);border:none;border-radius:var(--r);color:#fff;font-size:12px;font-weight:700;">+ Add API</button>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <thead><tr style="background:rgba(255,255,255,.03);">${['API Name','Status','Daily Calls','Avg Latency','Uptime'].map(h=>`<th style="padding:12px 20px;text-align:left;color:var(--dim);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.05em;border-bottom:1px solid var(--border);">${h}</th>`).join('')}</tr></thead>
        <tbody>${tableData.map((row,_i)=>`<tr style="transition:background .15s;" onmouseover="this.style.background='rgba(255,255,255,.02)'" onmouseout="this.style.background=''"><td style="padding:14px 20px;font-weight:600;border-bottom:1px solid var(--border);">${row.name}</td><td style="padding:14px 20px;border-bottom:1px solid var(--border);"><span style="padding:4px 10px;background:rgba(16,185,129,.12);color:var(--green);border-radius:99px;font-size:11px;font-weight:700;">● ${row.status}</span></td><td style="padding:14px 20px;color:var(--muted);border-bottom:1px solid var(--border);">${row.calls}</td><td style="padding:14px 20px;color:var(--muted);border-bottom:1px solid var(--border);">${row.latency}</td><td style="padding:14px 20px;color:var(--green);font-weight:700;border-bottom:1px solid var(--border);">${row.uptime}</td></tr>`).join('')}</tbody>
      </table>
    </div>
  </div>
</main>
<script>
function genData(n,base,vol){const d=[];let v=base;for(let i=0;i<n;i++){v+=( Math.random()-.45)*vol;d.push(Math.round(Math.max(0,v)));}return d;}
const labels30=Array.from({length:30},(_,i)=>{const d=new Date();d.setDate(d.getDate()-29+i);return d.getDate()+'/'+( d.getMonth()+1);});
const mc=document.getElementById('main-chart').getContext('2d');
const mcInst=new Chart(mc,{type:'line',data:{labels:labels30,datasets:[{label:'API Calls',data:genData(30,80000,8000),borderColor:'#6366f1',backgroundColor:'rgba(99,102,241,.08)',tension:.4,fill:true,pointRadius:0,borderWidth:2},{label:'Errors',data:genData(30,200,80),borderColor:'#ef4444',backgroundColor:'rgba(239,68,68,.05)',tension:.4,fill:true,pointRadius:0,borderWidth:2}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{color:'#94a3b8',font:{size:11}}}},scales:{x:{ticks:{color:'#64748b',maxTicksLimit:8},grid:{color:'rgba(255,255,255,.04)'}},y:{ticks:{color:'#64748b',callback:v=>v>=1000?( v/1000).toFixed(0)+'K':v},grid:{color:'rgba(255,255,255,.04)'}}}}});
new Chart(document.getElementById('pie-chart').getContext('2d'),{type:'doughnut',data:{labels:${JSON.stringify(apis.map(a=>a.name))},datasets:[{data:${JSON.stringify(apis.map(()=>Math.round(20+Math.random()*50)))},backgroundColor:['#6366f1','#10b981','#f59e0b','#ef4444','#8b5cf6'].slice(0,apis.length),borderWidth:0,hoverOffset:8}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom',labels:{color:'#94a3b8',padding:12,font:{size:11}}}}}});
function updateChart(p,btn){document.querySelectorAll('[onclick^="updateChart"]').forEach(b=>{b.style.background='rgba(255,255,255,.05)';b.style.borderColor='var(--border)';b.style.color='var(--muted)';});btn.style.background='var(--accent)';btn.style.borderColor='var(--accent)';btn.style.color='#fff';const pts={'1D':24,'7D':7,'30D':30,'90D':90}[p];mcInst.data.labels=Array.from({length:pts},(_,i)=>i+'');mcInst.data.datasets.forEach(ds=>ds.data=genData(pts,80000,8000));mcInst.update();}
function setNav(el,label){document.querySelectorAll('.nav-link').forEach(l=>l.classList.remove('active'));el.classList.add('active');document.getElementById('page-head').textContent=label;}
</script>
<style>@keyframes pulse{0%,100%{opacity:1}50%{opacity:.5}}</style>
</body></html>`;
  }

  // ---------------------------------------------------------------------------
  // Deployable app — generates { path, content }[] for static hosting
  // ---------------------------------------------------------------------------

  /**
   * Generate a self-contained web application with API data panels,
   * tabbed navigation, live status indicators, search/filter, and
   * responsive glassmorphism design.
   *
   * Returns an array of { path, content } file entries ready for deployment.
   */
  /** @internal Legacy alternate template preserved for reference */
  protected _generateDeployableAppAlternate(idea: AppIdea): Array<{ path: string; content: string }> {
    const appName = idea.appName || 'Generated App';
    const description = idea.description || '';
    const features = idea.features || [];
    const apis = idea.apis || [];
    const rationale = idea.rationale || '';

    // Build API mock data and service functions
    const apiMockBlocks = apis.map((api, _i) => {
      const mockObj = api.mockData || {
        items: [
          { id: 1, title: `${api.name} Item 1`, status: 'active', value: Math.floor(Math.random() * 1000) },
          { id: 2, title: `${api.name} Item 2`, status: 'pending', value: Math.floor(Math.random() * 1000) },
          { id: 3, title: `${api.name} Item 3`, status: 'active', value: Math.floor(Math.random() * 500) },
          { id: 4, title: `${api.name} Item 4`, status: 'completed', value: Math.floor(Math.random() * 800) },
        ],
        meta: { total: 4, source: api.name, lastUpdated: new Date().toISOString() }
      };
      return `    "${this.sanitizeFileName(api.name)}": ${JSON.stringify(mockObj, null, 6)}`;
    }).join(',\n');

    const apiTabButtons = apis.map((api, i) =>
      `          <button class="tab-btn${i === 0 ? ' active' : ''}" onclick="switchTab(${i})" id="tab-${i}">
            <span class="tab-icon">${['📊', '🔗', '⚡', '🌐', '📡'][i % 5]}</span>
            ${api.name}
          </button>`
    ).join('\n');

    const apiPanels = apis.map((api, i) => {
      return `          <div class="api-panel${i === 0 ? ' active' : ''}" id="panel-${i}">
            <div class="panel-header">
              <div>
                <h3>${api.name}</h3>
                <p class="panel-desc">${api.description || `Integration with ${api.name} API`}</p>
              </div>
              <div class="panel-status">
                <span class="status-dot active"></span>
                <span class="status-text">Connected</span>
              </div>
            </div>
            <div class="panel-stats">
              <div class="stat-card">
                <div class="stat-value" id="stat-count-${i}">—</div>
                <div class="stat-label">Total Records</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" id="stat-active-${i}">—</div>
                <div class="stat-label">Active</div>
              </div>
              <div class="stat-card">
                <div class="stat-value" id="stat-source-${i}">—</div>
                <div class="stat-label">Source</div>
              </div>
            </div>
            <div class="panel-toolbar">
              <input type="text" class="search-input" placeholder="Search ${api.name} data..." oninput="filterData(${i}, this.value)" />
              <button class="refresh-btn" onclick="refreshApiData(${i})">
                <span class="refresh-icon">↻</span> Refresh
              </button>
            </div>
            <div class="data-table-wrapper" id="table-${i}">
              <div class="loading-spinner">Loading data...</div>
            </div>
          </div>`;
    }).join('\n');

    const featureCards = features.map((f, i) =>
      `          <div class="feature-card" style="animation-delay: ${i * 0.1}s">
            <div class="feature-num">${String(i + 1).padStart(2, '0')}</div>
            <p class="feature-text">${f}</p>
          </div>`
    ).join('\n');

    // ── index.html ──────────────────────────────────────────────
    const indexHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="description" content="${description.replace(/"/g, '&quot;')}" />
  <title>${appName}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div id="app">
    <!-- Sidebar Navigation -->
    <aside class="sidebar">
      <div class="sidebar-brand">
        <div class="brand-icon">⚡</div>
        <span class="brand-name">${appName}</span>
      </div>
      <nav class="sidebar-nav">
        <a href="#" class="nav-item active" onclick="showSection('dashboard')">
          <span class="nav-icon">📊</span> Dashboard
        </a>
        <a href="#" class="nav-item" onclick="showSection('apis')">
          <span class="nav-icon">🔌</span> API Data
        </a>
        <a href="#" class="nav-item" onclick="showSection('features')">
          <span class="nav-icon">⚡</span> Features
        </a>
        <a href="#" class="nav-item" onclick="showSection('about')">
          <span class="nav-icon">ℹ️</span> About
        </a>
      </nav>
      <div class="sidebar-footer">
        <div class="sidebar-status">
          <span class="status-dot active"></span>
          <span>All systems operational</span>
        </div>
      </div>
    </aside>

    <!-- Main Content -->
    <main class="main-content">
      <!-- Top Bar -->
      <header class="topbar">
        <button class="menu-toggle" onclick="toggleSidebar()">☰</button>
        <h1 class="page-title" id="page-title">Dashboard</h1>
        <div class="topbar-actions">
          <span class="live-badge">
            <span class="live-dot"></span> LIVE
          </span>
        </div>
      </header>

      <!-- Dashboard Section -->
      <section class="content-section active" id="section-dashboard">
        <div class="hero-card">
          <div class="hero-content">
            <h2 class="hero-title">${appName}</h2>
            <p class="hero-desc">${description}</p>
            <div class="hero-actions">
              <button class="btn-primary" onclick="showSection('apis')">Explore API Data →</button>
              <button class="btn-secondary" onclick="showSection('features')">View Features</button>
            </div>
          </div>
          <div class="hero-stats">
            <div class="hero-stat">
              <div class="hero-stat-value">${apis.length}</div>
              <div class="hero-stat-label">APIs Integrated</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-value">${features.length}</div>
              <div class="hero-stat-label">Key Features</div>
            </div>
            <div class="hero-stat">
              <div class="hero-stat-value">Live</div>
              <div class="hero-stat-label">Status</div>
            </div>
          </div>
        </div>

        <!-- Quick API Overview Cards -->
        <div class="overview-grid">
${apis.map((api, i) => `          <div class="overview-card" onclick="showSection('apis'); setTimeout(() => switchTab(${i}), 100);">
            <div class="overview-icon">${['📊', '🔗', '⚡', '🌐', '📡'][i % 5]}</div>
            <h4>${api.name}</h4>
            <p>${(api.description || '').substring(0, 60)}${(api.description || '').length > 60 ? '…' : ''}</p>
            <span class="overview-tag">${api.category || 'API'}</span>
          </div>`).join('\n')}
        </div>

        <!-- Activity Feed -->
        <div class="activity-section">
          <h3 class="section-title">Recent Activity</h3>
          <div class="activity-feed" id="activity-feed"></div>
        </div>
      </section>

      <!-- API Data Section -->
      <section class="content-section" id="section-apis">
        <div class="tabs-container">
${apiTabButtons}
        </div>
        <div class="panels-container">
${apiPanels}
        </div>
      </section>

      <!-- Features Section -->
      <section class="content-section" id="section-features">
        <div class="features-header">
          <h2>Key Operational Features</h2>
          <p>${rationale.substring(0, 200)}${rationale.length > 200 ? '…' : ''}</p>
        </div>
        <div class="features-grid">
${featureCards}
        </div>
      </section>

      <!-- About Section -->
      <section class="content-section" id="section-about">
        <div class="about-card">
          <h2>About ${appName}</h2>
          <p>${description}</p>
          <h3>How the APIs Work Together</h3>
          <p>${rationale}</p>
          <h3>Integrated APIs</h3>
          <div class="api-badges">
${apis.map(api => `            <span class="api-badge">
              <span class="badge-dot"></span>
              ${api.name} <span class="badge-meta">${api.category || ''}</span>
            </span>`).join('\n')}
          </div>
          <div class="about-footer">
            <p>Generated by <strong>DevDice</strong> — AI-Powered API Mashup Generator</p>
          </div>
        </div>
      </section>
    </main>
  </div>

  <script src="app.js"></script>
</body>
</html>`;

    // ── styles.css ──────────────────────────────────────────────
    const stylesCss = `/* ═══════════════════════════════════════════════════════════════
   ${appName} — Generated by DevDice
   ═══════════════════════════════════════════════════════════════ */

:root {
  --bg-primary: #0a0e1a;
  --bg-secondary: #111827;
  --bg-card: #1a2035;
  --bg-elevated: #1e293b;
  --text-primary: #f1f5f9;
  --text-secondary: #94a3b8;
  --text-muted: #64748b;
  --accent: #6366f1;
  --accent-light: #818cf8;
  --accent-glow: rgba(99,102,241,0.3);
  --success: #10b981;
  --warning: #f59e0b;
  --error: #ef4444;
  --border: rgba(255,255,255,0.06);
  --border-hover: rgba(255,255,255,0.12);
  --sidebar-w: 260px;
  --radius: 12px;
  --radius-lg: 16px;
  --shadow: 0 4px 20px rgba(0,0,0,0.3);
  --transition: 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

* { margin: 0; padding: 0; box-sizing: border-box; }

body {
  font-family: 'Inter', -apple-system, system-ui, sans-serif;
  background: var(--bg-primary);
  color: var(--text-primary);
  min-height: 100vh;
  overflow-x: hidden;
}

#app {
  display: flex;
  min-height: 100vh;
}

/* ── Sidebar ──────────────────────────────────────── */
.sidebar {
  width: var(--sidebar-w);
  background: var(--bg-secondary);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  position: fixed;
  height: 100vh;
  z-index: 100;
  transition: transform var(--transition);
}

.sidebar-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 24px 20px;
  border-bottom: 1px solid var(--border);
}

.brand-icon {
  width: 36px;
  height: 36px;
  background: linear-gradient(135deg, var(--accent), #a855f7);
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 18px;
}

.brand-name {
  font-weight: 800;
  font-size: 16px;
  color: var(--text-primary);
}

.sidebar-nav {
  flex: 1;
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  border-radius: 10px;
  color: var(--text-secondary);
  text-decoration: none;
  font-weight: 500;
  font-size: 14px;
  transition: all var(--transition);
}

.nav-item:hover {
  background: rgba(255,255,255,0.05);
  color: var(--text-primary);
}

.nav-item.active {
  background: linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.1));
  color: var(--accent-light);
  font-weight: 600;
}

.nav-icon { font-size: 18px; }

.sidebar-footer {
  padding: 16px 20px;
  border-top: 1px solid var(--border);
}

.sidebar-status {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
}

.status-dot {
  width: 8px; height: 8px; border-radius: 50%;
  background: var(--text-muted);
}
.status-dot.active {
  background: var(--success);
  box-shadow: 0 0 8px rgba(16,185,129,0.5);
  animation: pulse-dot 2s infinite;
}

@keyframes pulse-dot {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}

/* ── Main Content ─────────────────────────────────── */
.main-content {
  flex: 1;
  margin-left: var(--sidebar-w);
  min-height: 100vh;
}

.topbar {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 16px 32px;
  background: rgba(17,24,39,0.8);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 50;
}

.menu-toggle {
  display: none;
  background: none;
  border: none;
  color: var(--text-primary);
  font-size: 24px;
  cursor: pointer;
}

.page-title {
  font-size: 20px;
  font-weight: 700;
  flex: 1;
}

.live-badge {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(16,185,129,0.1);
  border: 1px solid rgba(16,185,129,0.3);
  color: var(--success);
  padding: 6px 14px;
  border-radius: 20px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
}

.live-dot {
  width: 6px; height: 6px;
  background: var(--success);
  border-radius: 50%;
  animation: pulse-dot 1.5s infinite;
}

/* ── Sections ─────────────────────────────────────── */
.content-section {
  display: none;
  padding: 32px;
  animation: fadeIn 0.3s ease;
}
.content-section.active { display: block; }

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: translateY(0); }
}

/* ── Hero Card ────────────────────────────────────── */
.hero-card {
  background: linear-gradient(135deg, rgba(99,102,241,0.1), rgba(168,85,247,0.08));
  border: 1px solid rgba(99,102,241,0.2);
  border-radius: var(--radius-lg);
  padding: 40px;
  display: flex;
  gap: 40px;
  align-items: center;
  margin-bottom: 32px;
}

.hero-content { flex: 1; }

.hero-title {
  font-size: 32px;
  font-weight: 900;
  background: linear-gradient(135deg, #818cf8, #c084fc);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  margin-bottom: 12px;
}

.hero-desc {
  color: var(--text-secondary);
  line-height: 1.7;
  font-size: 15px;
  margin-bottom: 24px;
}

.hero-actions { display: flex; gap: 12px; }

.btn-primary {
  background: linear-gradient(135deg, var(--accent), #7c3aed);
  color: #fff;
  border: none;
  padding: 12px 24px;
  border-radius: 10px;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all var(--transition);
  box-shadow: 0 4px 16px var(--accent-glow);
}
.btn-primary:hover { transform: translateY(-2px); box-shadow: 0 6px 24px var(--accent-glow); }

.btn-secondary {
  background: rgba(255,255,255,0.05);
  color: var(--text-secondary);
  border: 1px solid var(--border-hover);
  padding: 12px 24px;
  border-radius: 10px;
  font-weight: 600;
  font-size: 14px;
  cursor: pointer;
  transition: all var(--transition);
}
.btn-secondary:hover { background: rgba(255,255,255,0.08); color: var(--text-primary); }

.hero-stats {
  display: flex;
  gap: 24px;
}

.hero-stat {
  text-align: center;
  padding: 16px 20px;
  background: rgba(255,255,255,0.04);
  border-radius: var(--radius);
  min-width: 100px;
}

.hero-stat-value {
  font-size: 28px;
  font-weight: 800;
  color: var(--accent-light);
}

.hero-stat-label {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 4px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* ── Overview Grid ────────────────────────────────── */
.overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  margin-bottom: 32px;
}

.overview-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 24px;
  cursor: pointer;
  transition: all var(--transition);
}
.overview-card:hover {
  border-color: var(--accent);
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(99,102,241,0.15);
}

.overview-icon {
  font-size: 28px;
  margin-bottom: 12px;
}

.overview-card h4 {
  font-size: 16px;
  font-weight: 700;
  margin-bottom: 6px;
}

.overview-card p {
  font-size: 13px;
  color: var(--text-muted);
  line-height: 1.5;
  margin-bottom: 12px;
}

.overview-tag {
  display: inline-block;
  background: rgba(99,102,241,0.12);
  color: var(--accent-light);
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
}

/* ── Tabs ─────────────────────────────────────────── */
.tabs-container {
  display: flex;
  gap: 8px;
  margin-bottom: 24px;
  overflow-x: auto;
  padding-bottom: 4px;
}

.tab-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 20px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  color: var(--text-secondary);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  transition: all var(--transition);
  white-space: nowrap;
  font-family: inherit;
}
.tab-btn:hover { border-color: var(--accent); color: var(--text-primary); }
.tab-btn.active {
  background: linear-gradient(135deg, rgba(99,102,241,0.15), rgba(168,85,247,0.1));
  border-color: var(--accent);
  color: var(--accent-light);
}

.tab-icon { font-size: 16px; }

/* ── API Panels ───────────────────────────────────── */
.api-panel { display: none; animation: fadeIn 0.3s ease; }
.api-panel.active { display: block; }

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.panel-header h3 {
  font-size: 22px;
  font-weight: 800;
}

.panel-desc {
  color: var(--text-muted);
  font-size: 14px;
  margin-top: 4px;
}

.panel-status {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  background: rgba(16,185,129,0.1);
  border-radius: 20px;
}

.status-text {
  font-size: 12px;
  font-weight: 600;
  color: var(--success);
}

.panel-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
  margin-bottom: 24px;
}

.stat-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
  text-align: center;
}

.stat-value {
  font-size: 24px;
  font-weight: 800;
  color: var(--accent-light);
}

.stat-label {
  font-size: 12px;
  color: var(--text-muted);
  margin-top: 4px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.panel-toolbar {
  display: flex;
  gap: 12px;
  margin-bottom: 20px;
}

.search-input {
  flex: 1;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 10px 16px;
  color: var(--text-primary);
  font-size: 14px;
  font-family: inherit;
  transition: border-color var(--transition);
}
.search-input:focus { outline: none; border-color: var(--accent); }
.search-input::placeholder { color: var(--text-muted); }

.refresh-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  background: rgba(99,102,241,0.1);
  border: 1px solid rgba(99,102,241,0.2);
  color: var(--accent-light);
  padding: 10px 20px;
  border-radius: 10px;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  transition: all var(--transition);
  font-family: inherit;
}
.refresh-btn:hover { background: rgba(99,102,241,0.2); }
.refresh-icon { display: inline-block; transition: transform 0.5s; }
.refresh-btn.spinning .refresh-icon { transform: rotate(360deg); }

/* ── Data Table ───────────────────────────────────── */
.data-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.data-table th {
  text-align: left;
  padding: 12px 16px;
  background: rgba(255,255,255,0.03);
  color: var(--text-muted);
  font-weight: 600;
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  border-bottom: 1px solid var(--border);
}

.data-table td {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  color: var(--text-secondary);
}

.data-table tr:hover td { background: rgba(255,255,255,0.02); }

.data-table-wrapper {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  overflow: hidden;
}

.loading-spinner {
  padding: 40px;
  text-align: center;
  color: var(--text-muted);
  animation: pulse-dot 1.5s infinite;
}

.badge {
  display: inline-block;
  padding: 3px 10px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
}
.badge.active { background: rgba(16,185,129,0.15); color: var(--success); }
.badge.pending { background: rgba(245,158,11,0.15); color: var(--warning); }
.badge.completed { background: rgba(99,102,241,0.15); color: var(--accent-light); }
.badge.error { background: rgba(239,68,68,0.15); color: var(--error); }

/* ── Features ─────────────────────────────────────── */
.features-header {
  margin-bottom: 32px;
}

.features-header h2 {
  font-size: 28px;
  font-weight: 800;
  margin-bottom: 8px;
}

.features-header p {
  color: var(--text-secondary);
  line-height: 1.7;
  font-size: 15px;
}

.features-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.feature-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 24px;
  transition: all var(--transition);
  animation: fadeIn 0.4s ease backwards;
}
.feature-card:hover {
  border-color: var(--accent);
  transform: translateY(-2px);
}

.feature-num {
  font-size: 32px;
  font-weight: 900;
  color: rgba(99,102,241,0.3);
  margin-bottom: 8px;
}

.feature-text {
  font-size: 15px;
  line-height: 1.6;
  color: var(--text-secondary);
}

/* ── About ────────────────────────────────────────── */
.about-card {
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  padding: 40px;
}

.about-card h2 {
  font-size: 28px;
  font-weight: 800;
  margin-bottom: 16px;
}

.about-card h3 {
  font-size: 18px;
  font-weight: 700;
  margin: 24px 0 12px;
  color: var(--accent-light);
}

.about-card p {
  color: var(--text-secondary);
  line-height: 1.7;
  font-size: 15px;
}

.api-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

.api-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 16px;
  background: rgba(99,102,241,0.1);
  border: 1px solid rgba(99,102,241,0.2);
  border-radius: 10px;
  font-size: 14px;
  font-weight: 600;
}

.badge-dot {
  width: 8px; height: 8px;
  background: var(--success);
  border-radius: 50%;
}

.badge-meta {
  color: var(--text-muted);
  font-weight: 400;
  font-size: 12px;
}

.about-footer {
  margin-top: 32px;
  padding-top: 20px;
  border-top: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 13px;
}

/* ── Activity Feed ────────────────────────────────── */
.section-title {
  font-size: 18px;
  font-weight: 700;
  margin-bottom: 16px;
}

.activity-feed {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.activity-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  font-size: 13px;
  color: var(--text-secondary);
  animation: slideIn 0.3s ease backwards;
}

@keyframes slideIn {
  from { opacity: 0; transform: translateX(-10px); }
  to { opacity: 1; transform: translateX(0); }
}

.activity-icon { font-size: 18px; }
.activity-time { margin-left: auto; color: var(--text-muted); font-size: 12px; }

/* ── Responsive ───────────────────────────────────── */
@media (max-width: 768px) {
  .sidebar { transform: translateX(-100%); }
  .sidebar.open { transform: translateX(0); }
  .main-content { margin-left: 0; }
  .menu-toggle { display: block; }
  .hero-card { flex-direction: column; }
  .hero-stats { flex-wrap: wrap; }
  .panel-stats { grid-template-columns: 1fr; }
  .content-section { padding: 16px; }
}
`;

    // ── app.js ───────────────────────────────────────────────────
    const appJs = `// ═══════════════════════════════════════════════════════════
// ${appName} — Fully Functioning Generated App
// Powered by DevDice
// ═══════════════════════════════════════════════════════════

// ── Mock API Data (simulates real API responses) ──────────
const API_DATA = {
${apiMockBlocks}
};

const API_NAMES = [${apis.map(a => `"${this.sanitizeFileName(a.name)}"`).join(', ')}];
const API_DISPLAY_NAMES = [${apis.map(a => `"${a.name}"`).join(', ')}];

// Store original data for filtering
const originalData = JSON.parse(JSON.stringify(API_DATA));

// ── Initialize App ────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Load data for all API panels
  API_NAMES.forEach((name, i) => loadApiData(i));
  // Generate activity feed
  generateActivityFeed();
});

// ── Section Navigation ────────────────────────────────────
function showSection(name) {
  document.querySelectorAll('.content-section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  
  const section = document.getElementById('section-' + name);
  if (section) section.classList.add('active');
  
  // Update active nav
  const navItems = document.querySelectorAll('.nav-item');
  const sectionNames = ['dashboard', 'apis', 'features', 'about'];
  const idx = sectionNames.indexOf(name);
  if (idx >= 0 && navItems[idx]) navItems[idx].classList.add('active');
  
  // Update page title
  const titles = { dashboard: 'Dashboard', apis: 'API Data', features: 'Features', about: 'About' };
  document.getElementById('page-title').textContent = titles[name] || name;
}

// ── Sidebar Toggle (Mobile) ──────────────────────────────
function toggleSidebar() {
  document.querySelector('.sidebar').classList.toggle('open');
}

// ── Tab Switching ─────────────────────────────────────────
function switchTab(index) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.api-panel').forEach(p => p.classList.remove('active'));
  
  const tab = document.getElementById('tab-' + index);
  const panel = document.getElementById('panel-' + index);
  if (tab) tab.classList.add('active');
  if (panel) panel.classList.add('active');
}

// ── Load API Data ─────────────────────────────────────────
function loadApiData(index) {
  const name = API_NAMES[index];
  const data = API_DATA[name];
  
  if (!data) return;
  
  // Simulate network delay for realism
  setTimeout(() => {
    // Update stats
    const items = data.items || data.data || [];
    const meta = data.meta || {};
    
    const countEl = document.getElementById('stat-count-' + index);
    const activeEl = document.getElementById('stat-active-' + index);
    const sourceEl = document.getElementById('stat-source-' + index);
    
    if (countEl) countEl.textContent = Array.isArray(items) ? items.length : '—';
    if (activeEl) {
      const activeCount = Array.isArray(items) ? items.filter(i => i.status === 'active').length : '—';
      activeEl.textContent = activeCount;
    }
    if (sourceEl) sourceEl.textContent = meta.source || API_DISPLAY_NAMES[index] || '—';
    
    // Render data table
    renderDataTable(index, items);
  }, 300 + Math.random() * 500);
}

// ── Render Data Table ─────────────────────────────────────
function renderDataTable(index, items) {
  const wrapper = document.getElementById('table-' + index);
  if (!wrapper) return;
  
  if (!Array.isArray(items) || items.length === 0) {
    wrapper.innerHTML = '<div class="loading-spinner">No data available</div>';
    return;
  }
  
  // Get columns from first item
  const columns = Object.keys(items[0]);
  
  let html = '<table class="data-table"><thead><tr>';
  columns.forEach(col => {
    html += '<th>' + col.charAt(0).toUpperCase() + col.slice(1) + '</th>';
  });
  html += '</tr></thead><tbody>';
  
  items.forEach(item => {
    html += '<tr>';
    columns.forEach(col => {
      const val = item[col];
      if (col === 'status') {
        html += '<td><span class="badge ' + val + '">' + val + '</span></td>';
      } else if (typeof val === 'object') {
        html += '<td>' + JSON.stringify(val) + '</td>';
      } else {
        html += '<td>' + val + '</td>';
      }
    });
    html += '</tr>';
  });
  
  html += '</tbody></table>';
  wrapper.innerHTML = html;
}

// ── Filter / Search ───────────────────────────────────────
function filterData(index, query) {
  const name = API_NAMES[index];
  const original = originalData[name];
  if (!original) return;
  
  const items = original.items || original.data || [];
  const q = query.toLowerCase().trim();
  
  if (!q) {
    renderDataTable(index, items);
    return;
  }
  
  const filtered = items.filter(item =>
    Object.values(item).some(v =>
      String(v).toLowerCase().includes(q)
    )
  );
  
  renderDataTable(index, filtered);
}

// ── Refresh Data ──────────────────────────────────────────
function refreshApiData(index) {
  const btn = document.querySelector('#panel-' + index + ' .refresh-btn');
  if (btn) {
    btn.classList.add('spinning');
    setTimeout(() => btn.classList.remove('spinning'), 600);
  }
  
  // Simulate data refresh with slight value changes
  const name = API_NAMES[index];
  const data = API_DATA[name];
  if (data && data.items) {
    data.items.forEach(item => {
      if (typeof item.value === 'number') {
        item.value = Math.floor(Math.random() * 1000);
      }
    });
    if (data.meta) data.meta.lastUpdated = new Date().toISOString();
  }
  
  const wrapper = document.getElementById('table-' + index);
  if (wrapper) wrapper.innerHTML = '<div class="loading-spinner">Refreshing data...</div>';
  
  loadApiData(index);
}

// ── Activity Feed ─────────────────────────────────────────
function generateActivityFeed() {
  const feed = document.getElementById('activity-feed');
  if (!feed) return;
  
  const activities = [
    { icon: '✅', text: 'All API connections verified successfully', time: 'Just now' },
    { icon: '📊', text: API_DISPLAY_NAMES[0] + ' data synchronized', time: '2m ago' },
    { icon: '⚡', text: 'Dashboard widgets loaded', time: '3m ago' },
    { icon: '🔄', text: 'Auto-refresh cycle completed', time: '5m ago' },
    { icon: '🚀', text: 'Application deployed and running', time: '10m ago' },
  ];
  
  if (API_DISPLAY_NAMES.length > 1) {
    activities.splice(2, 0, {
      icon: '🔗',
      text: API_DISPLAY_NAMES[1] + ' integration active',
      time: '2m ago'
    });
  }
  
  feed.innerHTML = activities.map((a, i) =>
    '<div class="activity-item" style="animation-delay: ' + (i * 0.08) + 's">' +
    '<span class="activity-icon">' + a.icon + '</span>' +
    '<span>' + a.text + '</span>' +
    '<span class="activity-time">' + a.time + '</span>' +
    '</div>'
  ).join('');
}
`;

    return [
      { path: 'index.html', content: indexHtml },
      { path: 'styles.css', content: stylesCss },
      { path: 'app.js', content: appJs },
    ];
  }

  // ---------------------------------------------------------------------------
  // Darwin Feature — style-variant generation
  // ---------------------------------------------------------------------------

  /**
   * Generate a style-variant project for the Darwin pipeline.
   * Returns a full GeneratedProject tinted toward the requested style.
   *
   * Styles:
   *  - alpha  → minimalist: stripped-down, essential features only
   *  - beta   → feature-rich: extra error handling, caching, logging
   *  - gamma  → creative UI: animations, gradients, bold layout
   *
   * The base generateProject() method is NOT altered.
   */
  async generateVariantProject(
    idea: AppIdea,
    style: 'alpha' | 'beta' | 'gamma',
  ): Promise<GeneratedProject> {
    try {
      logger.logInfo(`Darwin: generating ${style} variant`, { appName: idea.appName });

      const backend = this.generateVariantBackend(idea.apis, style);
      const frontend = this.generateVariantFrontend(idea, style);
      const readme = this.generateReadme(idea);

      return { backend, frontend, readme };
    } catch (error) {
      throw new CodeGenerationError(`Failed to generate ${style} variant`, {
        appName: idea.appName,
        style,
        originalError: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Generate a style-variant backend.
   */
  private generateVariantBackend(
    apis: APIMetadata[],
    style: 'alpha' | 'beta' | 'gamma',
  ): BackendCode {
    const base = this.generateBackend(apis);

    // Retrieve the original server file and augment based on style
    const serverCode = base.files.get('src/server.js') || '';

    let augmented: string;

    switch (style) {
      case 'alpha':
        // Minimalist: strip verbose comments, keep core only
        augmented =
          `// Alpha Variant — Minimalist Server\n` +
          serverCode
            .replace(/\/\*\*[\s\S]*?\*\//g, '') // strip JSDoc blocks
            .replace(/\/\/.*$/gm, '')            // strip inline comments
            .replace(/\n{3,}/g, '\n\n');          // collapse blank lines
        break;

      case 'beta':
        // Feature-rich: add caching layer, request logging, graceful shutdown
        augmented =
          `// Beta Variant — Feature-Rich Server\n` +
          `const cache = new Map();\n` +
          `const CACHE_TTL = 5 * 60 * 1000; // 5 minutes\n\n` +
          `function getCached(key) {\n` +
          `  const entry = cache.get(key);\n` +
          `  if (entry && Date.now() - entry.ts < CACHE_TTL) return entry.data;\n` +
          `  cache.delete(key);\n` +
          `  return null;\n` +
          `}\n\n` +
          `function setCached(key, data) {\n` +
          `  cache.set(key, { data, ts: Date.now() });\n` +
          `}\n\n` +
          serverCode +
          `\n\n// Request logging middleware\n` +
          `app.use((req, res, next) => {\n` +
          `  console.log(\`[\${new Date().toISOString()}] \${req.method} \${req.url}\`);\n` +
          `  next();\n` +
          `});\n` +
          `\n// Graceful shutdown\n` +
          `process.on('SIGTERM', () => { console.log('Shutting down…'); process.exit(0); });\n`;
        break;

      case 'gamma':
        // Creative UI: backend stays mostly the same, add CORS wildcard + pretty JSON
        augmented =
          `// Gamma Variant — Creative UI Backend\n` +
          serverCode +
          `\n\n// Pretty-print JSON responses for developer experience\n` +
          `app.set('json spaces', 2);\n`;
        break;

      default:
        augmented = serverCode;
    }

    const files = new Map(base.files);
    files.set('src/server.js', augmented);

    return { structure: base.structure, files };
  }

  /**
   * Generate a style-variant frontend.
   */
  private generateVariantFrontend(
    idea: AppIdea,
    style: 'alpha' | 'beta' | 'gamma',
  ): FrontendCode {
    const files = new Map<string, string>();

    // Build a variant-tinted App.jsx
    const appCode = this.buildVariantAppJsx(idea, style);
    files.set('src/App.jsx', appCode);

    // Reuse component generation from base (components are style-neutral)
    const usedComponentNames = new Set<string>();
    idea.apis.forEach((api, index) => {
      let componentName = this.toComponentName(api.name);
      if (usedComponentNames.has(componentName)) {
        componentName = `${componentName}${index}`;
      }
      usedComponentNames.add(componentName);
      files.set(
        `src/components/${componentName}.jsx`,
        this.generateComponentFile(api, componentName),
      );
    });

    // Variant CSS
    files.set('src/App.css', this.buildVariantCss(style));
    files.set('src/index.css', this.generateIndexCss());
    files.set('src/index.js', this.generateIndexFile());
    files.set('package.json', this.generateFrontendPackageJson(idea));

    const structure: FileStructure = {
      name: 'frontend',
      type: 'directory',
      children: [
        { name: 'src', type: 'directory', children: [
          { name: 'App.jsx', type: 'file' },
          { name: 'App.css', type: 'file' },
          { name: 'index.js', type: 'file' },
          { name: 'index.css', type: 'file' },
          { name: 'components', type: 'directory' },
        ]},
        { name: 'package.json', type: 'file' },
      ],
    };

    return { structure, files };
  }

  /**
   * Build a variant-tinted App.jsx.
   */
  private buildVariantAppJsx(idea: AppIdea, style: 'alpha' | 'beta' | 'gamma'): string {
    const componentImports = idea.apis
      .map((api) => {
        const name = this.toComponentName(api.name);
        return `import ${name} from './components/${name}';`;
      })
      .join('\n');

    const componentUsage = idea.apis
      .map((api) => `        <${this.toComponentName(api.name)} />`)
      .join('\n');

    switch (style) {
      case 'alpha':
        return `import React from 'react';
import './App.css';
${componentImports}

function App() {
  return (
    <div className="app">
      <h1>${idea.appName}</h1>
${componentUsage}
    </div>
  );
}

export default App;
`;

      case 'beta':
        return `import React, { useState, useEffect } from 'react';
import './App.css';
${componentImports}

function App() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    try {
      // Initialisation logic
      setLoading(false);
    } catch (err) {
      setError(err.message);
      setLoading(false);
    }
  }, []);

  if (loading) return <div className="loading">Loading ${idea.appName}…</div>;
  if (error) return <div className="error">Error: {error}</div>;

  return (
    <div className="app">
      <header className="app-header">
        <h1>${idea.appName}</h1>
        <p>${idea.description.substring(0, 120)}</p>
      </header>
      <main className="app-main">
${componentUsage}
      </main>
      <footer className="app-footer">
        <p>&copy; {new Date().getFullYear()} ${idea.appName}</p>
      </footer>
    </div>
  );
}

export default App;
`;

      case 'gamma':
        return `import React, { useState } from 'react';
import './App.css';
${componentImports}

function App() {
  const [activeTab, setActiveTab] = useState(0);
  const tabs = [${idea.apis.map((a) => `'${a.name}'`).join(', ')}];

  return (
    <div className="app gamma-theme">
      <header className="gamma-header">
        <h1 className="gamma-title">${idea.appName}</h1>
        <p className="gamma-subtitle">${idea.description.substring(0, 100)}</p>
      </header>
      <nav className="gamma-tabs">
        {tabs.map((tab, i) => (
          <button
            key={i}
            className={\`gamma-tab \${activeTab === i ? 'active' : ''}\`}
            onClick={() => setActiveTab(i)}
          >
            {tab}
          </button>
        ))}
      </nav>
      <main className="gamma-content">
${componentUsage}
      </main>
    </div>
  );
}

export default App;
`;

      default:
        return '';
    }
  }

  /**
   * Build variant-specific CSS.
   */
  private buildVariantCss(style: 'alpha' | 'beta' | 'gamma'): string {
    switch (style) {
      case 'alpha':
        return `/* Alpha — Minimalist */
.app { max-width: 800px; margin: 0 auto; padding: 1rem; font-family: system-ui, sans-serif; }
h1 { font-weight: 300; border-bottom: 1px solid #eee; padding-bottom: 0.5rem; }
`;

      case 'beta':
        return `/* Beta — Feature-Rich */
.app { max-width: 1200px; margin: 0 auto; padding: 2rem; font-family: 'Inter', sans-serif; }
.app-header { text-align: center; margin-bottom: 2rem; }
.app-header h1 { font-size: 2.5rem; color: #1a1a2e; }
.app-main { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 1.5rem; }
.app-footer { text-align: center; margin-top: 3rem; color: #888; font-size: 0.85rem; }
.loading, .error { display: flex; justify-content: center; align-items: center; min-height: 50vh; font-size: 1.2rem; }
.error { color: #e74c3c; }
`;

      case 'gamma':
        return `/* Gamma — Creative UI */
.gamma-theme {
  min-height: 100vh;
  background: linear-gradient(135deg, #0f0c29, #302b63, #24243e);
  color: #fff;
  font-family: 'Outfit', sans-serif;
}
.gamma-header {
  text-align: center;
  padding: 3rem 1rem 1rem;
}
.gamma-title {
  font-size: 3rem;
  background: linear-gradient(90deg, #f953c6, #b91d73);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: fadeIn 1s ease-in;
}
.gamma-subtitle { opacity: 0.8; margin-top: 0.5rem; }
.gamma-tabs {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
  padding: 1rem;
}
.gamma-tab {
  padding: 0.6rem 1.4rem;
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 999px;
  background: transparent;
  color: #fff;
  cursor: pointer;
  transition: all 0.3s ease;
}
.gamma-tab:hover, .gamma-tab.active {
  background: rgba(255,255,255,0.15);
  transform: scale(1.05);
}
.gamma-content { padding: 2rem; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
`;

      default:
        return '';
    }
  }
}
