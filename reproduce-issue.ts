
import { createOpenAI } from '@ai-sdk/openai';
import { streamText } from 'ai';

async function main() {
    const moonshot = createOpenAI({
        apiKey: 'sk-test',
        baseURL: 'https://api.moonshot.cn/v1',
    });

    try {
        console.log('Calling streamText...');
        await streamText({
            model: moonshot('moonshotai/kimi-k2-thinking'),
            messages: [{ role: 'user', content: 'test' }],
        });
    } catch (error: any) {
        console.log('Error caught!');
        console.log('URL:', error.url);
        console.log('Full error:', error);
    }
}

main();
