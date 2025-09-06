# Open Lovable

Describe your dream website and watch AI build it instantly. Create React apps from natural language descriptions without needing to clone existing websites. For a complete cloud solution, check out [Lovable.dev ❤️](https://lovable.dev/).

<img src="https://media1.giphy.com/media/v1.Y2lkPTc5MGI3NjExbmZtaHFleGRsMTNlaWNydGdianI4NGQ4dHhyZjB0d2VkcjRyeXBucCZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/ZFVLWMa6dVskQX0qu1/giphy.gif" alt="Open Lovable Demo" width="100%"/>



## Setup

1. **Clone & Install**
```bash
git clone https://github.com/mendableai/open-lovable.git
cd open-lovable
npm install
```

2. **Add `.env.local`**
```env
# Required
E2B_API_KEY=your_e2b_api_key  # Get from https://e2b.dev (Sandboxes)

# Required (need at least one AI provider)
ANTHROPIC_API_KEY=your_anthropic_api_key  # Get from https://console.anthropic.com
OPENAI_API_KEY=your_openai_api_key  # Get from https://platform.openai.com (GPT-5)
GEMINI_API_KEY=your_gemini_api_key  # Get from https://aistudio.google.com/app/apikey
GROQ_API_KEY=your_groq_api_key  # Get from https://console.groq.com (Fast inference - Kimi K2 recommended)
```

3. **Run**
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)  

## How to Use

1. **Describe Your Vision**: Enter a detailed description of the website you want to create
   - Example: "A modern portfolio website with dark theme for a photographer, including a hero section, gallery with lightbox, about section, and contact form"

2. **AI Generation**: The AI will analyze your description and generate a complete React application with:
   - Professional, responsive design
   - All requested features and functionality
   - Clean, modern UI with Tailwind CSS
   - Proper component structure

3. **Live Preview**: Your generated website appears instantly in a live sandbox environment

4. **Iterate and Refine**: Chat with the AI to make modifications, add features, or adjust the design

## Features

- 🎨 **Natural Language Input**: Describe your website in plain English
- ⚡ **Instant Generation**: Complete React apps created in seconds
- 📱 **Responsive Design**: Mobile-first, professional layouts
- 🎯 **No Website Cloning Required**: Create original designs from scratch
- 💬 **Conversational Editing**: Modify and enhance your website through chat
- 🔧 **Live Sandbox**: Real-time preview with instant updates
- 📦 **Smart Dependencies**: Automatic package detection and installation

## Examples

Try these example descriptions:

- "A landing page for a SaaS productivity app with hero section, features grid, pricing table, and testimonials"
- "An e-commerce product showcase for handmade jewelry with product gallery, filtering, and shopping cart"
- "A restaurant website with menu, location map, reservation system, and photo gallery"
- "A personal blog with post listings, article pages, author bio, and newsletter signup"

## License

MIT
