# Project Overview

This is a Next.js project that uses AI to generate React applications. Users can describe their desired application in plain text, and the AI will generate the code for a complete React application.

The project is structured as a standard Next.js application with the `app` directory. It uses TypeScript and Tailwind CSS for styling. The backend is implemented as a set of API routes in the `app/api` directory. The core of the application is the `app/api/generate-ai-code-stream/route.ts` file, which streams the AI-generated code to the frontend.

The frontend is built with React and uses a variety of libraries for UI components, including Radix UI and Shadcn UI. The styling is highly customized through the `tailwind.config.ts` file, which defines a rich design system.

# Building and Running

To build and run this project, you will need to have Node.js and pnpm installed.

1.  **Install dependencies:**

    ```bash
    pnpm install
    ```

2.  **Set up environment variables:**

    Create a `.env.local` file in the root of the project and add the necessary environment variables. You can use `.env.example` as a template. At a minimum, you will need to provide an API key for at least one of the supported AI providers (Gemini, Anthropic, OpenAI, Groq).

3.  **Run the development server:**

    ```bash
    pnpm dev
    ```

    This will start the development server on `http://localhost:3000`.

# Development Conventions

*   **Styling:** Styling is done exclusively with Tailwind CSS. The `tailwind.config.ts` file defines a custom theme with a wide range of colors, sizes, and fonts. There are also custom plugins that add new utility classes.
*   **Components:** The project uses a mix of custom components and components from the Radix UI and Shadcn UI libraries. Components are located in the `components` directory.
*   **API Routes:** The backend is implemented as a set of API routes in the `app/api` directory. The main logic for AI code generation is in `app/api/generate-ai-code-stream/route.ts`.
*   **Linting:** The project uses ESLint for linting. You can run the linter with the following command:

    ```bash
    pnpm lint
    ```
