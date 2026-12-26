WebLLM 0.2.89 from https://github.com/mlc-ai/web-llm (Apache-2.0).
The ESM distribution is minified with only the engine factory and model registry exported.
To reproduce in an empty working directory with Node 24:

    npm install --ignore-scripts @mlc-ai/web-llm@0.2.89 esbuild@0.28.2
    echo "export {CreateMLCEngine,prebuiltAppConfig} from '@mlc-ai/web-llm';" > entry.mjs
    node_modules/.bin/esbuild entry.mjs --bundle --minify --format=esm --target=es2022 --legal-comments=eof --outfile=webllm.mjs
    cp node_modules/@mlc-ai/web-llm/LICENSE .

The optional runtime is loaded only inside the Qwen worker. No model weights
are included. WebLLM downloads the selected Qwen2.5 Instruct MLC model and
matching WebGPU runtime on explicit request.
