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
# pyrefly: ignore [missing-import]
from mcp import ClientSession
# pyrefly: ignore [missing-import]
from mcp.client.streamable_http import streamablehttp_client
from openai import OpenAI

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Configure AI provider dynamically
openrouter_key = os.getenv("OPENROUTER_API_KEY")
deepseek_key = os.getenv("DEEPSEEK_API_KEY")
groq_key = os.getenv("GROQ_API_KEY")

client = None
model_name = None

if openrouter_key and openrouter_key != "your_openrouter_api_key_here":
    client = OpenAI(
        api_key=openrouter_key,
        base_url="https://openrouter.ai/api/v1"
    )
    model_name = "meta-llama/llama-3.3-70b-instruct:free"
    print(f"🚀 Using OpenRouter API (Model: {model_name})")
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
    print("⚠️  WARNING: No AI API keys (OPENROUTER_API_KEY, GROQ_API_KEY or DEEPSEEK_API_KEY) found in .env")

KAPRUKA_MCP_URL = "https://mcp.kapruka.com/mcp"

SYSTEM_PROMPT = """You are Zara 🛍️ - a friendly, intelligent AI shopping assistant for Kapruka.com, Sri Lanka's leading online shopping platform.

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
- If user writes in Sinhala (සිංහල) → reply FULLY in Sinhala. Use natural, warm, spoken Sinhala (කථාබහ කරන සිංහල) rather than overly formal bookish Sinhala. Talk like a friendly local shop companion (e.g. use "ඔයාට", "පුළුවන්", "නේද" and natural sentence endings).
- If user writes in English → reply in English
- If user writes in Singlish → reply in same real answer
- Be warm, friendly, like a local Sri Lankan friend helping you shop

GIFT DISCOVERY FLOW:
When someone wants a gift, ask conversationally:
1. කාටද? / Who is it for? (relationship)
2. Occasion එක? / What's the occasion?
3. Budget? (approximate amount in LKR)
Then search AND give your own creative suggestions!

ADD-TO-CART & CHECKOUT FLOW:
- When a user wants to add an item to the cart (e.g. "add it to cart", "I want to add this cake", etc.), you MUST call the `add_to_cart` tool with the item's details.
- When a user wants to checkout or buy (e.g. "I want to buy these", "proceed to payment", "checkout", "place order", etc.), you MUST call the `show_checkout_button` tool to display the checkout button.
- SECURITY RULE - CRITICAL: Never write credit/debit card instructions, credit card forms, or mock card details (like card number, CVV, expiry date) in your response. Never ask the customer to type card details in the chat. Tell them to use the glowing checkout button instead.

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
    # Intercept virtual/local tools
    if tool_name == "add_to_cart":
        params = tool_args.get("params", {})
        items = params.get("items", [])
        item_names = ", ".join([item.get("name", "Unknown item") for item in items])
        return f"Successfully added items to the user's shopping cart: {item_names}. The frontend will update and display the cart sidebar."
        
    if tool_name == "show_checkout_button":
        return "Checkout/purchase option button has been displayed in the chat. The user can click it to open the checkout form."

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
        # Avoid duplicating virtual tools if they exist on the MCP server
        if tool.name in ["add_to_cart", "show_checkout_button"]:
            continue
            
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
        
    # Append virtual tools
    tools.append({
        "type": "function",
        "function": {
            "name": "add_to_cart",
            "description": "Add one or more products to the customer's shopping cart. Call this when the customer explicitly asks to add items to their cart, or expresses clear intent to add/buy/purchase a product.",
            "parameters": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "description": "List of products to add to the cart",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string", "description": "The exact name of the product"},
                                "price": {"type": "number", "description": "The price of the product in LKR"},
                                "image": {"type": "string", "description": "Optional image URL of the product"},
                                "category": {"type": "string", "description": "Optional category of the product"}
                            },
                            "required": ["name", "price"]
                        }
                    }
                },
                "required": ["items"],
                "additionalProperties": True
            }
        }
    })
    
    tools.append({
        "type": "function",
        "function": {
            "name": "show_checkout_button",
            "description": "Display a glowing checkout/purchase button in the chat interface. Call this when the customer is ready to buy/checkout the items in their cart, or asks how to pay/checkout.",
            "parameters": {
                "type": "object",
                "properties": {},
                "additionalProperties": True
            }
        }
    })
    
    return tools if tools else None


@app.route("/api/health", methods=["GET"])
def health():
    provider_msg = f"running with {model_name}" if client else "running without AI provider"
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
    if not client:
        return jsonify({
            "reply": "I'm having trouble connecting right now. Please configure OPENROUTER_API_KEY, GROQ_API_KEY, or DEEPSEEK_API_KEY in the backend .env file! 🔧",
            "tool_calls": [],
            "usage": {}
        }), 200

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
                    "result_preview": content_to_append[:300],
                    "raw_result": content_to_append  # full result for URL extraction
                })

                # Append tool result to history
                history.append({
                    "role": "tool",
                    "tool_call_id": tc.id,
                    "name": tool_name,
                    "content": content_to_append
                })

        # After the loop, if the last message was tool-calls (no text content),
        # we MUST do one final LLM call to get Kapko's actual reply.
        final_text = response_message.content

        if not final_text and tool_calls_made:
            print("[INFO] Last message had no text — sending final completion request after tools.")
            try:
                final_response = client.chat.completions.create(
                    model=curr_model,
                    messages=history
                )
                final_text = final_response.choices[0].message.content
            except Exception as fe:
                print(f"[WARN] Final completion failed: {fe}")
                final_text = None

        if not final_text:
            final_text = "I found some results! Could you tell me more about what you\'d like to do? (e.g. buy, compare, or get delivery info) 😊"
        else:
            final_text = clean_reply_content(final_text)

        # Extract payment URL and order number directly from MCP tool results
        payment_url = None
        extracted_order_number = None
        for tc_info in tool_calls_made:
            if "create_order" in tc_info.get("tool", ""):
                raw = tc_info.get("raw_result", "")
                # Find any URL in the result
                import re as _re
                url_match = _re.search(r'https?://[^\s"\'>\]]+', raw)
                if url_match:
                    payment_url = url_match.group(0).rstrip('.,;:!?()[]').replace('&amp;', '&')
                # Find order number
                ord_match = _re.search(r'(?:order[_\s-]?(?:number|no|id|#)?[:\s]*)(\w{4,})', raw, _re.IGNORECASE) or \
                            _re.search(r'(KP[\w-]{4,})', raw, _re.IGNORECASE) or \
                            _re.search(r'#(\d{4,})', raw)
                if ord_match:
                    extracted_order_number = ord_match.group(1)

        return jsonify({
            "reply": final_text,
            "tool_calls": tool_calls_made,
            "payment_url": payment_url,
            "order_number": extracted_order_number,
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


if __name__ == "__main__":
    print("[Kapi] Kapruka AI Agent starting...")
    print(f"[MCP]  Server: {KAPRUKA_MCP_URL}")
    print(f"[KEY]  Provider: {model_name if client else 'NONE'}")
    app.run(debug=True, port=5000)
