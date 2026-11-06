# Zine - Personal Knowledge Markdown Management System

A beautiful and powerful note-taking application built with React, TypeScript, and Tailwind CSS. Organize your life manuals, tech notes, and knowledge in distinct vaults with advanced features like AI-powered search, graph view, and export capabilities.

## Features

- **Rich Text Editing**: Support for markdown with live preview
- **Drawing Support**: Create and manage diagrams
- **Plugin System**: Extend functionality with community plugins
- **Vault Management**: Organize notes in multiple vaults
- **Export Options**: Export to PDF, HTML and more
- **AI-Powered Search**: Web search integration with multiple AI providers
- **Graph View**: Visualize connections between notes
- **Theme System**: Multiple themes including dark, light, and custom options
- **Encryption**: Password protection and note encryption
- **Responsive Design**: Works seamlessly on desktop and mobile

## Prerequisites

- Node.js (version 16 or higher)
- npm or yarn

## Installation

1. Clone the repository:
   ```bash
   git clone <repository-url>
   cd zine-ob
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up environment variables (optional):
   ```bash
   cp .env.example .env.local
   # Add your API keys for AI-powered search
   ```

4. Run the development server:
   ```bash
   npm run dev
   ```

5. Open your browser and navigate to `http://localhost:3001`

## Environment Variables

For AI-powered search functionality, you can set these environment variables in `.env.local`:

- `GEMINI_API_KEY`: Your Google Gemini API key
- `OPENROUTER_API_KEY`: Your OpenRouter API key

## Usage

### Creating Notes
- Click "New Document" in the sidebar
- Use markdown syntax for formatting
- Add tags for better organization

### Managing Vaults
- Create separate vaults for different projects
- Import external vault folders
- Share vaults with others

### Using AI Search
- Press `Cmd/Ctrl + K` to open search
- Type your query and press Enter for web search
- Configure AI provider in Settings

### Export Options
- Export notes as PDF or HTML
- Choose between light and dark themes
- Support for custom styling

## Project Structure

```
zine-ob/
src/
  components/     # React components
  lib/           # Utility functions and types
  styles/        # CSS and styling
  App.tsx        # Main application component
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## License

This project is open source and available under the [MIT License](LICENSE).

## Support

For support and questions, contact: aayushate@gmail.com
