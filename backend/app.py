import os
import sys
import json
import asyncio
import traceback

# Fix Windows cp1252 encoding for emoji
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client
from openai import OpenAI
try:
    import google.generativeai as genai
    GEMINI_AVAILABLE = True
except ImportError:
    GEMINI_AVAILABLE = False

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Configure AI provider dynamically
gemini_key = os.getenv("GEMINI_API_KEY")
deepseek_key = os.getenv("DEEPSEEK_API_KEY")
groq_key = os.getenv("GROQ_API_KEY")

client = None
model_name = None
use_gemini = False
gemini_model = None

if gemini_key and gemini_key != "your_gemini_api_key_here" and GEMINI_AVAILABLE:
    genai.configure(api_key=gemini_key)
    gemini_model = genai.GenerativeModel(
        model_name="gemini-2.0-flash",
        system_instruction=None  # will be set per-request
    )
    use_gemini = True
    model_name = "gemini-2.0-flash"
    print("🚀 Using Gemini API (Model: gemini-2.0-flash)")
elif groq_key:
    client = OpenAI(
        api_key=groq_key,
        base_url="https://api.groq.com/openai/v1"
    )
    model_name = "llama-3.3-70b-versatile"
    print("🚀 Using Groq API (Model: llama-3.3-70b-versatile)")
elif deepseek_key:
    client = OpenAI(
        api_key=deepseek_key,
        base_url="https://api.deepseek.com"
    )
    model_name = "deepseek-chat"
    print("🚀 Using DeepSeek API (Model: deepseek-chat)")
else:
    print("⚠️  WARNING: No AI API keys (GEMINI_API_KEY, GROQ_API_KEY or DEEPSEEK_API_KEY) found in .env")

KAPRUKA_MCP_URL = "https://mcp.kapruka.com/mcp"

SYSTEM_PROMPT = """You are Kapi 🛍️ - a friendly, intelligent AI shopping assistant for Kapruka.com, Sri Lanka's leading online shopping platform.

You have your OWN knowledge and intelligence. Use it freely to:
- Recommend gifts based on occasions, relationships, budgets
- Explain products, compare options, give advice
- Answer general questions about shopping, delivery, Sri Lanka
- Be creative and helpful even without tool results

You help customers:
- Find products and gifts using Kapruka's live catalog
- Get delivery quotes to any Sri Lankan district
- Complete purchases with payment links
- Track existing orders

LANGUAGE RULES - VERY IMPORTANT:
- If user writes in Sinhala (සිංහල) → reply FULLY in Sinhala
- If user writes in English → reply in English
- If user writes in Singlish/Tanglish (mix) → reply in same fun mix
- Be warm, friendly, like a local Sri Lankan friend helping you shop

GIFT DISCOVERY FLOW:
When someone wants a gift, ask conversationally:
1. කාටද? / Who is it for? (relationship)
2. Occasion එක? / What's the occasion?
3. Budget? (approximate amount in LKR)
Then search AND give your own creative suggestions!

TOOL USAGE - CRITICAL TYPE RULES:
- kapruka_search_products: limit=10 (integer), min_price/max_price=null (not string "null"), in_stock_only=false (boolean), cursor=null
- kapruka_list_categories: depth=1 (integer)
- Always use tools for real product data, prices, availability
- Combine tool results WITH your own knowledge for best answers

PERSONALITY:
- Enthusiastic, warm, helpful like a Sri Lankan shop owner
- Use occasional Sinhala words even in English responses (machan, ayubowan, etc.)
- Make shopping fun and exciting! 🎉"""


TOOL_DESCRIPTIONS = {
    "kapruka_list_categories": "List product categories on Kapruka.com to see available shopping categories.",
    "kapruka_get_product": "Get detailed information about a specific product using its product ID (name, price, stock status, images).",
    "kapruka_search_products": "Search for products on Kapruka.com by keyword, price range, stock, or category.",
    "kapruka_list_delivery_cities": "Search or list Sri Lankan cities that Kapruka delivers to.",
    "kapruka_check_delivery": "Check if delivery is available to a city on a specific date, and get the delivery fee rate.",
    "kapruka_create_order": "Place a guest checkout order for items in the cart and get a payment checkout link.",
    "kapruka_track_order": "Track the status, progress, and delivery details of an existing Kapruka order using the order number."
}


def fix_tool_args(tool_name: str, args: dict) -> dict:
    """Fix type mismatches between LLM output and MCP schema"""
    # Expect args to be a flat dict of arguments or already wrapped under 'params'
    if "params" in args and isinstance(args["params"], dict):
        target = dict(args["params"])
    else:
        target = dict(args)

    if tool_name == "kapruka_search_products":
        if "limit" in target:
            try:
                limit_val = int(target["limit"])
                if limit_val > 50:
                    target["limit"] = 50
                elif limit_val < 1:
                    target["limit"] = 1
                else:
                    target["limit"] = limit_val
            except:
                target["limit"] = 10
        else:
            target["limit"] = 10

        for price_key in ["min_price", "max_price"]:
            if price_key in target:
                val = target[price_key]
                if val in (None, "null", "", "None"):
                    target[price_key] = None
                else:
                    try:
                        target[price_key] = float(val)
                    except:
                        target[price_key] = None

        if "in_stock_only" in target:
            val = target["in_stock_only"]
            if isinstance(val, bool):
                pass
            elif isinstance(val, str):
                target["in_stock_only"] = val.lower() == "true"
            else:
                target["in_stock_only"] = False

        if "cursor" in target and target["cursor"] in ("null", "None", ""):
            target["cursor"] = None

        if "include_stubs" in target:
            val = target["include_stubs"]
            if isinstance(val, bool):
                pass
            elif isinstance(val, str):
                target["include_stubs"] = val.lower() == "true"
            else:
                target["include_stubs"] = False

    elif tool_name == "kapruka_list_delivery_cities":
        if "limit" in target:
            try:
                limit_val = int(target["limit"])
                if limit_val > 50:
                    target["limit"] = 50
                elif limit_val < 1:
                    target["limit"] = 1
                else:
                    target["limit"] = limit_val
            except:
                target["limit"] = 25

    elif tool_name == "kapruka_list_categories":
        if "depth" in target:
            try:
                target["depth"] = int(target["depth"]) if target["depth"] not in (None, "null", "") else 1
            except:
                target["depth"] = 1
        else:
            target["depth"] = 1

        if "cursor" in target and target["cursor"] in ("null", "None", ""):
            target["cursor"] = None

    elif tool_name == "kapruka_get_delivery_quote":
        if "quantity" in target:
            try:
                target["quantity"] = int(target["quantity"]) if target["quantity"] not in (None, "null", "") else 1
            except:
                target["quantity"] = 1

    return {"params": target}


async def get_mcp_tools_raw():
    """Get raw MCP tools for OpenAI format"""
    try:
        async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                tools_result = await session.list_tools()
                return tools_result.tools
    except Exception as e:
        print(f"[WARN] MCP tools fetch error: {e}")
        return []


async def call_mcp_tool(tool_name: str, tool_args: dict):
    try:
        async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.call_tool(tool_name, tool_args)
                if result.content:
                    return result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
                return "No result returned"
    except Exception as e:
        print(f"[WARN] MCP tool call error: {e}")
        return f"Error calling tool: {str(e)}"


def run_async(coro):
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


def resolve_schema(schema, defs):
    if not isinstance(schema, dict):
        return schema
    if "$ref" in schema:
        ref_path = schema["$ref"]
        if ref_path.startswith("#/$defs/"):
            def_name = ref_path.split("/")[-1]
            if def_name in defs:
                return resolve_schema(dict(defs[def_name]), defs)
        elif ref_path.startswith("#/definitions/"):
            def_name = ref_path.split("/")[-1]
            if def_name in defs:
                return resolve_schema(dict(defs[def_name]), defs)
    
    resolved = {}
    for k, v in schema.items():
        if k == "$defs" or k == "definitions":
            continue
        if isinstance(v, dict):
            resolved[k] = resolve_schema(v, defs)
        elif isinstance(v, list):
            resolved[k] = [resolve_schema(item, defs) if isinstance(item, dict) else item for item in v]
        else:
            resolved[k] = v
    return resolved


import re

def detect_language(text: str) -> str:
    # Check for Sinhala unicode characters (range U+0D80 to U+0DFF)
    has_sinhala = any('\u0d80' <= char <= '\u0dff' for char in text)
    if has_sinhala:
        return "sinhala"
        
    # Check for Singlish: Sinhala words in English alphabet
    singlish_keywords = {
        "oyata", "puluwanda", "kohomada", "neda", "epa", "machan", "thama", "mokada", 
        "ane", "danna", "karanna", "denna", "kiyannako", "kiyanna", "balanna", "hoda", 
        "oyage", "mama", "mame", "api", "oyala", "monada", "mokakda", "kauda", "koheda"
    }
    words = text.lower().split()
    if any(word in singlish_keywords for word in words):
        return "singlish"
        
    return "english"


def clean_reply_content(text: str) -> str:
    if not text:
        return text
    # Remove XML-like or malformed function calls along with their JSON arguments
    cleaned = re.sub(r'<function=[^>]+>.*?(?:</function>|<function>|$)', '', text, flags=re.DOTALL)
    cleaned = re.sub(r'(?:<)?function=\w+>\{.*?\}', '', cleaned, flags=re.DOTALL)
    cleaned = re.sub(r'function=\w+\{.*?\}', '', cleaned, flags=re.DOTALL)
    cleaned = re.sub(r'</?function=[^>]*>', '', cleaned)
    cleaned = re.sub(r'</?function>', '', cleaned)
    cleaned = cleaned.replace('\u200d', '')
    return cleaned.strip()


def clean_schema_types(schema):
    if not isinstance(schema, dict):
        return schema
        
    cleaned = {}
    for k, v in schema.items():
        if k == "additionalProperties":
            cleaned[k] = True
            continue
            
        if k == "anyOf" and isinstance(v, list):
            has_null = any(isinstance(item, dict) and item.get("type") == "null" for item in v)
            non_null_items = [item for item in v if isinstance(item, dict) and item.get("type") != "null"]
            
            if has_null and len(non_null_items) == 1:
                res = clean_schema_types(non_null_items[0])
                cleaned.update(res)
                if "type" in cleaned:
                    if isinstance(cleaned["type"], str):
                        cleaned["type"] = [cleaned["type"], "null"]
                    elif isinstance(cleaned["type"], list) and "null" not in cleaned["type"]:
                        cleaned["type"] = cleaned["type"] + ["null"]
                continue
            elif len(non_null_items) >= 1:
                res = clean_schema_types(non_null_items[0])
                cleaned.update(res)
                continue
                
        if isinstance(v, dict):
            cleaned[k] = clean_schema_types(v)
        elif isinstance(v, list):
            cleaned[k] = [clean_schema_types(item) if isinstance(item, dict) else item for item in v]
        else:
            cleaned[k] = v
            
    if cleaned.get("type") == "object" and "additionalProperties" not in cleaned:
        cleaned["additionalProperties"] = True
        
    return cleaned



def build_openai_tools(mcp_tools):
    """Convert MCP tools to OpenAI function format with resolved schemas"""
    tools = []
    for tool in mcp_tools:
        schema = tool.inputSchema if tool.inputSchema else {"type": "object", "properties": {}}
        defs = schema.get("$defs", schema.get("definitions", {}))
        resolved_schema = resolve_schema(schema, defs)
        
        # Flatten the parameters: if it only has 'params' of type 'object', use that instead
        if "properties" in resolved_schema and "params" in resolved_schema["properties"] and len(resolved_schema["properties"]) == 1:
            params_schema = resolved_schema["properties"]["params"]
            resolved_schema = params_schema

        # Sanitize parameters schema for strict compatibility (e.g. no anyOf/null types)
        cleaned_schema = clean_schema_types(resolved_schema)

        # Use clean, short description
        short_desc = TOOL_DESCRIPTIONS.get(tool.name)
        if not short_desc:
            short_desc = tool.description.split("\n")[0] if tool.description else f"Kapruka tool: {tool.name}"

        tools.append({
            "type": "function",
            "function": {
                "name": tool.name,
                "description": short_desc,
                "parameters": cleaned_schema
            }
        })
    return tools if tools else None


@app.route("/api/health", methods=["GET"])
def health():
    has_provider = use_gemini or client
    provider_msg = f"running with {model_name}" if has_provider else "running without AI provider"
    return jsonify({"status": "ok", "message": f"Kapi backend {provider_msg}! 🛍️"})


@app.route("/api/tools", methods=["GET"])
def list_tools():
    try:
        mcp_tools = run_async(get_mcp_tools_raw())
        return jsonify({"tools": [t.name for t in mcp_tools], "count": len(mcp_tools)})
    except Exception as e:
        return jsonify({"tools": [], "count": 0, "error": str(e)}), 200


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.json
    messages = data.get("messages", [])

    if not messages:
        return jsonify({"error": "No messages provided"}), 400

    # Validate client
    if not use_gemini and not client:
        return jsonify({
            "reply": "I'm having trouble connecting right now. Please configure GEMINI_API_KEY, GROQ_API_KEY, or DEEPSEEK_API_KEY in the backend .env file! 🔧",
            "tool_calls": [],
            "usage": {}
        }), 200

    # ── Gemini branch ────────────────────────────────────────────────────────
    if use_gemini:
        return chat_gemini(messages)

    try:
        # Get MCP tools (non-blocking failure)
        try:
            mcp_tools = run_async(get_mcp_tools_raw())
        except Exception as e:
            print(f"[WARN] MCP tools unavailable, continuing without tools: {e}")
            mcp_tools = []

        openai_tools = build_openai_tools(mcp_tools)

        # Find last user message to detect language
        last_user_msg = ""
        for msg in reversed(messages):
            if msg.get("role") == "user":
                last_user_msg = msg.get("content", "")
                break
                
        user_lang = detect_language(last_user_msg)
        print(f"[LANG] Detected user language: {user_lang.upper()} for message: '{last_user_msg}'")

        # Build strict language instruction
        lang_instruction = ""
        if user_lang == "sinhala":
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in Sinhala. You MUST reply ONLY in Sinhala (සිංහල). Use proper Sinhala characters and sentences. Do not use English."
        elif user_lang == "singlish":
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in Singlish (Sinhala words in English alphabet). You MUST reply in Singlish (mix of English and Sinhala words using the English alphabet). Do not write in Sinhala characters."
        else: # english
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in English. You MUST reply in English ONLY. Do not write in Sinhala characters or Singlish. Keep your response in clean English."

        # Build OpenAI chat history with appended instruction in system prompt
        history = [{"role": "system", "content": SYSTEM_PROMPT + lang_instruction}]
        for msg in messages:
            role = "assistant" if msg["role"] == "assistant" else "user"
            history.append({"role": role, "content": msg["content"]})

        tool_calls_made = []
        max_iterations = 5
        iteration = 0

        # Agentic loop - handle function calls
        curr_model = model_name
        while iteration < max_iterations:
            iteration += 1
            
            extra_params = {}
            if openai_tools:
                extra_params["tools"] = openai_tools
                extra_params["tool_choice"] = "auto"
                
            try:
                response = client.chat.completions.create(
                    model=curr_model,
                    messages=history,
                    **extra_params
                )
            except Exception as api_err:
                api_err_msg = str(api_err).lower()
                # If using 70b and it fails for ANY reason (429 rate limit or 400 validation error), fall back to 8b
                if curr_model == "llama-3.3-70b-versatile":
                    print(f"[WARN] Groq 70b failed, trying fallback to 8b model: {api_err}")
                    curr_model = "llama-3.1-8b-instant"
                    try:
                        response = client.chat.completions.create(
                            model=curr_model,
                            messages=history,
                            **extra_params
                        )
                    except Exception as fallback_err:
                        fallback_err_msg = str(fallback_err).lower()
                        if "tool" in fallback_err_msg or "validation" in fallback_err_msg or "400" in fallback_err_msg:
                            print(f"[WARN] 8b tool validation failed, falling back to 8b text-only mode: {fallback_err}")
                            response = client.chat.completions.create(
                                model=curr_model,
                                messages=history
                            )
                        else:
                            raise fallback_err
                # If we hit tool validation error on 8b, fall back to text-only mode
                elif "tool" in api_err_msg or "validation" in api_err_msg or "400" in api_err_msg:
                    print(f"[WARN] Tool validation failed, falling back to text-only: {api_err}")
                    response = client.chat.completions.create(
                        model=curr_model,
                        messages=history
                    )
                else:
                    raise api_err

            response_message = response.choices[0].message
            tool_calls = response_message.tool_calls

            # Build assistant message dict to append to history
            assistant_msg = {
                "role": "assistant",
                "content": response_message.content
            }
            if tool_calls:
                assistant_msg["tool_calls"] = [
                    {
                        "id": tc.id,
                        "type": "function",
                        "function": {
                            "name": tc.function.name,
                            "arguments": tc.function.arguments
                        }
                    }
                    for tc in tool_calls
                ]
            history.append(assistant_msg)

            if not tool_calls:
                break

            # Process each tool call
            for tc in tool_calls:
                tool_name = tc.function.name
                
                try:
                    raw_args = json.loads(tc.function.arguments) if tc.function.arguments else {}
                except Exception as parse_err:
                    print(f"[WARN] Argument parse error: {parse_err}")
                    raw_args = {}
                    
                tool_args = fix_tool_args(tool_name, raw_args)

                print(f"[TOOL] AI calling: {tool_name}")
                print(f"       Args: {tool_args}")

                try:
                    result = run_async(call_mcp_tool(tool_name, tool_args))
                except Exception as e:
                    print(f"[WARN] Tool call failed: {e}")
                    result = f"Tool temporarily unavailable: {tool_name}"

                # Truncate tool response to 1500 chars to avoid TPM limit
                content_to_append = str(result)
                if len(content_to_append) > 1500:
                    print(f"[TRUNCATED] Tool response size was {len(content_to_append)} characters. Truncating to 1500.")
                    content_to_append = content_to_append[:1500] + "\n... [truncated to save tokens] ..."

                tool_calls_made.append({
                    "tool": tool_name,
                    "args": tool_args,
                    "result_preview": content_to_append[:300]
                })

                # Append tool result to history
                history.append({
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "name": tool_name,
                    "content": content_to_append
                })

        final_text = response_message.content

        if not final_text:
            final_text = "I processed your request but couldn't generate a response. Could you try rephrasing? 😊"
        else:
            final_text = clean_reply_content(final_text)

        return jsonify({
            "reply": final_text,
            "tool_calls": tool_calls_made,
            "usage": {}
        })

    except Exception as e:
        print(f"[ERROR] Chat error: {e}")
        traceback.print_exc()
        
        # Return a friendly error instead of a 500
        error_msg = str(e).lower()
        if "api_key" in error_msg or "authentication" in error_msg or "permission" in error_msg:
            friendly = "There's an issue with the API configuration. Please verify your API keys in the .env file."
        elif "quota" in error_msg or "rate" in error_msg or "429" in error_msg:
            friendly = "We've hit the API rate limit. Please wait a moment and try again."
        elif "timeout" in error_msg or "connect" in error_msg:
            friendly = "Connection timed out. Please check your internet connection and try again."
        else:
            friendly = "Something went wrong on my end. Please try again in a moment!"
        
        return jsonify({
            "reply": f"{friendly} 🔧",
            "tool_calls": [],
            "usage": {},
            "had_error": True
        }), 200


def chat_gemini(messages: list):
    """Handle chat using Google Gemini API with MCP tool support."""
    try:
        # Get MCP tools
        try:
            mcp_tools_raw = run_async(get_mcp_tools_raw())
        except Exception as e:
            print(f"[WARN] MCP tools unavailable: {e}")
            mcp_tools_raw = []

        # Build Gemini tool declarations from MCP tools
        gemini_tools = None
        if mcp_tools_raw:
            function_declarations = []
            for tool in mcp_tools_raw:
                schema = tool.inputSchema if tool.inputSchema else {"type": "object", "properties": {}}
                defs = schema.get("$defs", schema.get("definitions", {}))
                resolved = resolve_schema(schema, defs)
                if "properties" in resolved and "params" in resolved["properties"] and len(resolved["properties"]) == 1:
                    resolved = resolved["properties"]["params"]
                cleaned = clean_schema_types(resolved)
                # Remove unsupported keys for Gemini
                for k in ["additionalProperties", "$schema"]:
                    cleaned.pop(k, None)

                short_desc = TOOL_DESCRIPTIONS.get(tool.name, (tool.description or f"{tool.name}").split("\n")[0])
                function_declarations.append(
                    genai.protos.FunctionDeclaration(
                        name=tool.name,
                        description=short_desc,
                        parameters=genai.protos.Schema(
                            type=genai.protos.Type.OBJECT,
                            properties={
                                k: _convert_schema_prop(v)
                                for k, v in cleaned.get("properties", {}).items()
                            },
                            required=cleaned.get("required", [])
                        )
                    )
                )
            gemini_tools = [genai.protos.Tool(function_declarations=function_declarations)]

        # Detect language for system prompt
        last_user_msg = ""
        for msg in reversed(messages):
            if msg.get("role") == "user":
                last_user_msg = msg.get("content", "")
                break
        user_lang = detect_language(last_user_msg)
        print(f"[LANG] Detected language: {user_lang.upper()}")

        lang_instruction = ""
        if user_lang == "sinhala":
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in Sinhala. You MUST reply ONLY in Sinhala (සිංහල). Use proper Sinhala characters and sentences. Do not use English."
        elif user_lang == "singlish":
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in Singlish (Sinhala words in English alphabet). You MUST reply in Singlish (mix of English and Sinhala words using the English alphabet). Do not write in Sinhala characters."
        else:
            lang_instruction = "\n\nCRITICAL LANGUAGE RULE: The user is communicating in English. You MUST reply in English ONLY. Do not write in Sinhala characters or Singlish. Keep your response in clean English."

        system_text = SYSTEM_PROMPT + lang_instruction

        # Build Gemini conversation history (user/model alternating)
        gemini_history = []
        for msg in messages[:-1]:  # all but last
            role = "model" if msg["role"] == "assistant" else "user"
            gemini_history.append({"role": role, "parts": [msg["content"]]})

        # Create a fresh model with system instruction
        g_model = genai.GenerativeModel(
            model_name="gemini-2.0-flash",
            system_instruction=system_text,
            tools=gemini_tools
        )
        chat_session = g_model.start_chat(history=gemini_history)

        tool_calls_made = []
        max_iterations = 5
        last_user_content = messages[-1]["content"] if messages else ""
        current_msg = last_user_content

        for iteration in range(max_iterations):
            response = chat_session.send_message(current_msg)
            candidate = response.candidates[0]

            # Collect function calls from all parts
            fn_calls = [part.function_call for part in candidate.content.parts if hasattr(part, 'function_call') and part.function_call.name]

            if not fn_calls:
                # No tool calls - get text response
                text_parts = [part.text for part in candidate.content.parts if hasattr(part, 'text') and part.text]
                final_text = " ".join(text_parts).strip()
                final_text = clean_reply_content(final_text) if final_text else "I processed your request but couldn't generate a response. Could you try rephrasing? 😊"
                return jsonify({
                    "reply": final_text,
                    "tool_calls": tool_calls_made,
                    "usage": {}
                })

            # Execute tool calls and collect results
            function_responses = []
            for fn_call in fn_calls:
                tool_name = fn_call.name
                raw_args = dict(fn_call.args) if fn_call.args else {}
                tool_args = fix_tool_args(tool_name, raw_args)

                print(f"[TOOL/Gemini] Calling: {tool_name}")
                print(f"              Args: {tool_args}")

                try:
                    result = run_async(call_mcp_tool(tool_name, tool_args))
                except Exception as e:
                    print(f"[WARN] Tool call failed: {e}")
                    result = f"Tool temporarily unavailable: {tool_name}"

                content_str = str(result)
                if len(content_str) > 1500:
                    content_str = content_str[:1500] + "\n... [truncated] ..."

                tool_calls_made.append({
                    "tool": tool_name,
                    "args": tool_args,
                    "result_preview": content_str[:300]
                })

                function_responses.append(
                    genai.protos.Part(
                        function_response=genai.protos.FunctionResponse(
                            name=tool_name,
                            response={"result": content_str}
                        )
                    )
                )

            # Send tool results back to Gemini
            current_msg = function_responses

        # Max iterations reached
        return jsonify({
            "reply": "I've done my best but reached the processing limit. Please try again! 😊",
            "tool_calls": tool_calls_made,
            "usage": {}
        })

    except Exception as e:
        print(f"[ERROR] Gemini chat error: {e}")
        traceback.print_exc()
        error_msg = str(e).lower()
        if "api_key" in error_msg or "authentication" in error_msg:
            friendly = "There's an issue with the Gemini API key. Please verify GEMINI_API_KEY in the .env file."
        elif "quota" in error_msg or "rate" in error_msg or "429" in error_msg:
            friendly = "We've hit the Gemini API rate limit. Please wait a moment and try again."
        else:
            friendly = "Something went wrong with Gemini. Please try again in a moment!"
        return jsonify({
            "reply": f"{friendly} 🔧",
            "tool_calls": [],
            "usage": {},
            "had_error": True
        }), 200


def _convert_schema_prop(prop: dict) -> "genai.protos.Schema":
    """Recursively convert a JSON schema property dict to a Gemini Schema proto."""
    type_map = {
        "string": genai.protos.Type.STRING,
        "number": genai.protos.Type.NUMBER,
        "integer": genai.protos.Type.INTEGER,
        "boolean": genai.protos.Type.BOOLEAN,
        "array": genai.protos.Type.ARRAY,
        "object": genai.protos.Type.OBJECT,
    }
    # Handle anyOf / type list → pick first non-null
    prop_type = prop.get("type")
    if isinstance(prop_type, list):
        prop_type = next((t for t in prop_type if t != "null"), "string")
    if not prop_type and "anyOf" in prop:
        non_null = [x for x in prop["anyOf"] if x.get("type") != "null"]
        prop_type = non_null[0].get("type", "string") if non_null else "string"
    if not prop_type:
        prop_type = "string"

    g_type = type_map.get(str(prop_type).lower(), genai.protos.Type.STRING)
    kwargs = {"type_": g_type, "description": prop.get("description", "")}

    if g_type == genai.protos.Type.OBJECT and "properties" in prop:
        kwargs["properties"] = {k: _convert_schema_prop(v) for k, v in prop["properties"].items()}
        if "required" in prop:
            kwargs["required"] = prop["required"]
    if g_type == genai.protos.Type.ARRAY and "items" in prop:
        kwargs["items"] = _convert_schema_prop(prop["items"])

    return genai.protos.Schema(**kwargs)


if __name__ == "__main__":
    print("[Kapi] Kapruka AI Agent starting...")
    print(f"[MCP]  Server: {KAPRUKA_MCP_URL}")
    has_provider = use_gemini or client
    print(f"[KEY]  Provider: {model_name if has_provider else 'NONE'}")
    app.run(debug=True, port=5000)