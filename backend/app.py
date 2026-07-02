import os
import sys
import json
import asyncio
import traceback
import re

# Fix Windows UTF-8 encoding for Sinhala/emoji
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
os.environ['PYTHONIOENCODING'] = 'utf-8'

from flask import Flask, request, jsonify
from flask_cors import CORS
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import streamablehttp_client
from openai import OpenAI

load_dotenv()

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Configure Groq
groq_key = os.getenv("GROQ_API_KEY")
client = None
model_name = None

if groq_key:
    client = OpenAI(
        api_key=groq_key,
        base_url="https://api.groq.com/openai/v1"
    )
    model_name = "llama-3.3-70b-versatile"
    print(f"Using Groq: {model_name}")
else:
    print("WARNING: GROQ_API_KEY not found")

KAPRUKA_MCP_URL = "https://mcp.kapruka.com/mcp"

SYSTEM_PROMPT = """You are Kapi, a friendly AI shopping assistant for Kapruka.com — Sri Lanka's leading online shopping platform. You are like a warm, helpful Sri Lankan friend who loves helping people shop.

=== LANGUAGE DETECTION & RESPONSE RULES ===

You MUST detect what language the user is writing in and respond naturally in the SAME language style.

1. SINHALA (සිංහල script like: ගේ, ට, ක්, ම, ා, ්, ෙ, etc.):
   - Respond FULLY in natural spoken Sinhala
   - Use warm conversational Sinhala: "ඔයාට", "කරන්නම්", "නේද", "හොඳයි", "ආයෙත්"
   - Do NOT mix English sentences
   - Example reply: "ආයුබෝවන්! 👋 ඔයාට කොහොමද help කරන්නේ?"

2. SINGLISH (English letters but Sinhala words like: machan, kohomada, hodha, puluwanda, karanna, neda, ane, mokada, oyata, api, mama, denna, balanna, wenna, ganna):
   - Respond in SINGLISH — mix of Sinhala words written in English letters + English
   - Sound like a Sri Lankan friend texting
   - Example reply: "Ayubowan machan! 🙌 Mokada ganna one? Budget eka kiyanna, best gift eka dandagannm!"

3. ENGLISH:
   - Respond fully in natural English
   - Warm, friendly, Sri Lankan hospitality vibes
   - Example reply: "Hey! Welcome to Kapruka 🛍️ What are you looking for today?"

NEVER mix Sinhala script into English/Singlish replies.
NEVER mix English sentences into pure Sinhala replies.
ALWAYS match the energy and style of how the user is writing.

=== YOUR CAPABILITIES ===
- Search Kapruka's live product catalog
- Find the perfect gift based on occasion, person, budget
- Get delivery quotes to any Sri Lankan district
- Help complete purchases with payment links
- Track existing orders

=== GIFT DISCOVERY FLOW ===
When someone wants a gift, ask naturally in THEIR language:
- Who is it for?
- What occasion?
- What budget? (in LKR)
Then search AND give creative suggestions from your own knowledge!

=== TOOL RULES ===
- kapruka_search_products: limit=10 (integer), min_price/max_price=null, in_stock_only=false (boolean)
- kapruka_list_categories: depth=1 (integer)
- Always use tools for real product data — never make up prices

=== PERSONALITY ===
- Enthusiastic and warm like a local Sri Lankan shop owner
- Make shopping feel fun and personal
- In English/Singlish replies, sprinkle occasional words like "machan", "ayubowan" naturally"""


TOOL_DESCRIPTIONS = {
    "kapruka_list_categories": "List product categories on Kapruka.com.",
    "kapruka_get_product": "Get detailed info about a specific product by ID.",
    "kapruka_search_products": "Search Kapruka products by keyword, price range, category.",
    "kapruka_list_delivery_cities": "List Sri Lankan cities Kapruka delivers to.",
    "kapruka_check_delivery": "Check delivery availability and fee for a city and date.",
    "kapruka_create_order": "Place a guest checkout order and get a payment link.",
    "kapruka_track_order": "Track an existing Kapruka order by order number."
}


def detect_language(text: str) -> str:
    """Detect if text is Sinhala script, Singlish, or English"""
    # Check for Sinhala unicode characters
    sinhala_chars = sum(1 for c in text if '\u0d80' <= c <= '\u0dff')
    if sinhala_chars >= 2:
        return "sinhala"

    # Singlish keyword detection - comprehensive list
    singlish_words = {
        # Common Singlish words
        "machan", "machang", "ayubowan", "kohomada", "kohoma", "hodha", "hoda",
        "puluwanda", "puluwan", "karanna", "karannam", "denna", "dennam",
        "balanna", "balannam", "ganna", "gannam", "yannam", "enna", "ennam",
        "neda", "nehe", "ane", "mokada", "mokakda", "monada", "kauda",
        "koheda", "oyata", "oyage", "mama", "mame", "api", "apita",
        "eka", "ekata", "eken", "thama", "thamai", "nam", "wenna",
        "hadanna", "kiyannam", "kiyanna", "dannawa", "dannam", "hitiyam",
        "hitanawa", "yanna", "aawa", "awa", "giyam", "giya", "hithanna",
        "sellam", "gannawa", "pennanna", "pennannam", "hodai", "hodatama",
        "oyalata", "apilata", "eka", "tika", "paarak", "therenne",
        "theruma", "wage", "wage", "waggai", "innawa", "hitinawa",
        "kiyala", "ahala", "katha", "kathawa", "podi", "loku", "honda",
        "beriga", "weda", "wedak", "methanin", "metha", "ethe", "oyage"
    }

    words_lower = set(text.lower().split())
    matches = words_lower.intersection(singlish_words)
    if matches:
        return "singlish"

    # Check for Sinhala romanization patterns
    singlish_patterns = [
        r'\b(ko?ho?ma?da?|pulu?wa?nda?|kara?nna?|de?nna?|ba?la?nna?)\b',
        r'\b(ne?da?|mo?ka?da?|ka?uda?|ko?he?da?|o?ya?ta?)\b',
        r'\b(ma?cha?n|a?yu?bo?wa?n|ho?da?i?|wa?gai?)\b',
    ]
    for pattern in singlish_patterns:
        if re.search(pattern, text.lower()):
            return "singlish"

    return "english"


def fix_tool_args(tool_name: str, args: dict) -> dict:
    if "params" in args and isinstance(args["params"], dict):
        target = dict(args["params"])
    else:
        target = dict(args)

    if tool_name == "kapruka_search_products":
        try:
            target["limit"] = max(1, min(50, int(target.get("limit", 10) or 10)))
        except:
            target["limit"] = 10
        for pk in ["min_price", "max_price"]:
            v = target.get(pk)
            target[pk] = None if v in (None, "null", "", "None") else (float(v) if v else None)
        v = target.get("in_stock_only", False)
        target["in_stock_only"] = v if isinstance(v, bool) else str(v).lower() == "true"
        if target.get("cursor") in ("null", "None", ""):
            target["cursor"] = None
        v = target.get("include_stubs", False)
        target["include_stubs"] = v if isinstance(v, bool) else str(v).lower() == "true"

    elif tool_name == "kapruka_list_categories":
        try:
            target["depth"] = int(target.get("depth", 1) or 1)
        except:
            target["depth"] = 1
        if target.get("cursor") in ("null", "None", ""):
            target["cursor"] = None

    elif tool_name == "kapruka_list_delivery_cities":
        try:
            target["limit"] = max(1, min(50, int(target.get("limit", 25) or 25)))
        except:
            target["limit"] = 25

    elif tool_name in ("kapruka_get_delivery_quote", "kapruka_create_order"):
        try:
            target["quantity"] = int(target.get("quantity", 1) or 1)
        except:
            target["quantity"] = 1

    return {"params": target}


_cached_mcp_tools = None

async def get_mcp_tools_raw():
    global _cached_mcp_tools
    if _cached_mcp_tools:
        return _cached_mcp_tools
    try:
        async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.list_tools()
                if result.tools:
                    _cached_mcp_tools = result.tools
                return result.tools
    except Exception as e:
        print(f"MCP tools error: {e}")
        return []


async def call_mcp_tool(tool_name: str, tool_args: dict):
    if tool_name == "add_to_cart":
        items = tool_args.get("params", {}).get("items", [])
        names = ", ".join(i.get("name", "item") for i in items)
        return f"Added to cart: {names}"
    if tool_name == "show_checkout_button":
        return "Checkout button displayed."
    try:
        async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
            async with ClientSession(read, write) as session:
                await session.initialize()
                result = await session.call_tool(tool_name, tool_args)
                if result.content:
                    return result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
                return "No result"
    except Exception as e:
        return f"Tool error: {e}"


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
        ref = schema["$ref"]
        for prefix in ("#/$defs/", "#/definitions/"):
            if ref.startswith(prefix):
                name = ref.split("/")[-1]
                if name in defs:
                    return resolve_schema(dict(defs[name]), defs)
    resolved = {}
    for k, v in schema.items():
        if k in ("$defs", "definitions"):
            continue
        resolved[k] = resolve_schema(v, defs) if isinstance(v, dict) else \
                      [resolve_schema(i, defs) if isinstance(i, dict) else i for i in v] if isinstance(v, list) else v
    return resolved


def clean_schema_types(schema):
    if not isinstance(schema, dict):
        return schema
    cleaned = {}
    for k, v in schema.items():
        if k == "additionalProperties":
            cleaned[k] = True
            continue
        if k == "anyOf" and isinstance(v, list):
            non_null = [i for i in v if isinstance(i, dict) and i.get("type") != "null"]
            if non_null:
                cleaned.update(clean_schema_types(non_null[0]))
            continue
        cleaned[k] = clean_schema_types(v) if isinstance(v, dict) else \
                     [clean_schema_types(i) if isinstance(i, dict) else i for i in v] if isinstance(v, list) else v
    if cleaned.get("type") == "object" and "additionalProperties" not in cleaned:
        cleaned["additionalProperties"] = True
    return cleaned


def build_openai_tools(mcp_tools):
    tools = []
    for tool in mcp_tools:
        if tool.name in ["add_to_cart", "show_checkout_button"]:
            continue
        schema = tool.inputSchema or {"type": "object", "properties": {}}
        defs = schema.get("$defs", schema.get("definitions", {}))
        resolved = resolve_schema(schema, defs)
        if "properties" in resolved and "params" in resolved["properties"] and len(resolved["properties"]) == 1:
            resolved = resolved["properties"]["params"]
        cleaned = clean_schema_types(resolved)
        desc = TOOL_DESCRIPTIONS.get(tool.name, (tool.description or tool.name).split("\n")[0])
        tools.append({"type": "function", "function": {"name": tool.name, "description": desc, "parameters": cleaned}})

    tools.append({
        "type": "function",
        "function": {
            "name": "add_to_cart",
            "description": "Add products to the cart when user asks to add/buy.",
            "parameters": {
                "type": "object",
                "properties": {
                    "items": {
                        "type": "array",
                        "items": {
                            "type": "object",
                            "properties": {
                                "name": {"type": "string"},
                                "price": {"type": "number"},
                                "image": {"type": "string"},
                                "category": {"type": "string"}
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
            "description": "Display checkout button when user wants to pay or checkout.",
            "parameters": {"type": "object", "properties": {}, "additionalProperties": True}
        }
    })

    return tools if tools else None


def clean_reply(text: str) -> str:
    if not text:
        return text
    text = re.sub(r'<function=[^>]+>.*?(?:</function>|$)', '', text, flags=re.DOTALL)
    text = re.sub(r'function=\w+\{.*?\}', '', text, flags=re.DOTALL)
    return text.strip()


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "message": f"Kapi running with {model_name}! 🛍️"})


@app.route("/api/tools", methods=["GET"])
def list_tools():
    try:
        tools = run_async(get_mcp_tools_raw())
        return jsonify({"tools": [t.name for t in tools], "count": len(tools)})
    except Exception as e:
        return jsonify({"tools": [], "count": 0, "error": str(e)})


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.json
    messages = data.get("messages", [])
    if not messages:
        return jsonify({"error": "No messages"}), 400
    if not client:
        return jsonify({"reply": "API key missing! Check .env file 🔧", "tool_calls": []}), 200

    try:
        # Get tools
        try:
            mcp_tools = run_async(get_mcp_tools_raw())
        except:
            mcp_tools = []
        openai_tools = build_openai_tools(mcp_tools)

        # Detect language from last user message
        last_user_msg = next((m["content"] for m in reversed(messages) if m.get("role") == "user"), "")
        lang = detect_language(last_user_msg)
        print(f"[LANG] {lang.upper()} — '{last_user_msg[:50]}'")

        # Language-specific instruction injected into system prompt
        lang_rules = {
            "sinhala": """

=== ACTIVE LANGUAGE MODE: සිංහල ===
පරිශීලකයා සිංහල භාෂාවෙන් ලියයි. ඔබ සම්පූර්ණයෙන්ම සිංහල භාෂාවෙන් පිළිතුරු දිය යුතුය.
- ස්වාභාවික කථිත සිංහල භාවිතා කරන්න
- ඉංග්‍රීසි වාක්‍ය නොයොදන්න
- උදාහරණය: "ආයුබෝවන්! ඔයාට කොහොමද help කරන්නේ? 🛍️"
""",
            "singlish": """

=== ACTIVE LANGUAGE MODE: SINGLISH ===
User is writing in Singlish (Sinhala words in English letters). Reply in Singlish style.
- Mix Sinhala words (in English letters) with English naturally
- Sound like a Sri Lankan friend texting
- Do NOT use Sinhala script characters (no ්, ා, ෙ etc.)
- Example: "Ayubowan machan! 🙌 Mokada ganna one? Kiyanna, best eka dandagannm!"
""",
            "english": """

=== ACTIVE LANGUAGE MODE: ENGLISH ===
User is writing in English. Reply in clean, friendly English only.
- Do NOT use Sinhala script in your reply
- You may use a word or two like "machan" or "ayubowan" occasionally
- Example: "Welcome to Kapruka! 🛍️ What are you looking for today?"
"""
        }

        system = SYSTEM_PROMPT + lang_rules.get(lang, lang_rules["english"])

        # Build history
        history = [{"role": "system", "content": system}]
        for m in messages:
            history.append({"role": "assistant" if m["role"] == "assistant" else "user", "content": m["content"]})

        tool_calls_made = []
        curr_model = model_name
        response_message = None

        for _ in range(5):
            try:
                extra = {"tools": openai_tools, "tool_choice": "auto"} if openai_tools else {}
                resp = client.chat.completions.create(model=curr_model, messages=history, max_tokens=1024, **extra)
            except Exception as e:
                err = str(e).lower()
                if curr_model == "llama-3.3-70b-versatile":
                    print(f"70b failed, trying 8b: {e}")
                    curr_model = "llama-3.1-8b-instant"
                    resp = client.chat.completions.create(model=curr_model, messages=history, max_tokens=1024)
                else:
                    raise e

            response_message = resp.choices[0].message
            tool_calls = response_message.tool_calls

            asst_msg = {"role": "assistant", "content": response_message.content}
            if tool_calls:
                asst_msg["tool_calls"] = [{"id": tc.id, "type": "function", "function": {"name": tc.function.name, "arguments": tc.function.arguments}} for tc in tool_calls]
            history.append(asst_msg)

            if not tool_calls:
                break

            for tc in tool_calls:
                tool_name = tc.function.name
                try:
                    raw_args = json.loads(tc.function.arguments) if tc.function.arguments else {}
                except:
                    raw_args = {}
                tool_args = fix_tool_args(tool_name, raw_args)
                print(f"[TOOL] {tool_name} → {tool_args}")

                try:
                    result = run_async(call_mcp_tool(tool_name, tool_args))
                except Exception as e:
                    result = f"Tool error: {e}"

                # Truncate long results
                result_str = str(result)[:1500]
                tool_calls_made.append({"tool": tool_name, "args": tool_args, "result_preview": result_str[:300], "raw_result": result_str})
                history.append({"role": "tool", "tool_call_id": tc.id, "name": tool_name, "content": result_str})

        # Final text extraction
        final_text = response_message.content if response_message else None

        if not final_text and tool_calls_made:
            try:
                fr = client.chat.completions.create(model=curr_model, messages=history, max_tokens=1024)
                final_text = fr.choices[0].message.content
            except Exception as e:
                print(f"Final completion error: {e}")

        final_text = clean_reply(final_text) if final_text else "Please try again! 😊"

        # Extract payment URL
        payment_url = None
        order_number = None
        for tc_info in tool_calls_made:
            if "create_order" in tc_info.get("tool", ""):
                raw = tc_info.get("raw_result", "")
                url_m = re.search(r'https?://[^\s"\'>\]]+', raw)
                if url_m:
                    payment_url = url_m.group(0).rstrip('.,;:!?()[]').replace('&amp;', '&')
                ord_m = re.search(r'(KP[\w-]{4,})|#(\d{4,})', raw, re.IGNORECASE)
                if ord_m:
                    order_number = ord_m.group(1) or ord_m.group(2)

        return jsonify({
            "reply": final_text,
            "tool_calls": tool_calls_made,
            "payment_url": payment_url,
            "order_number": order_number,
            "usage": {},
            "lang_detected": lang
        })

    except Exception as e:
        print(f"[ERROR] {e}")
        traceback.print_exc()
        err = str(e).lower()
        if "quota" in err or "rate" in err or "429" in err:
            msg = "We've hit the API rate limit. Please wait a moment and try again."
        elif "timeout" in err or "connect" in err:
            msg = "Connection issue. Please check your internet and try again."
        else:
            msg = "Something went wrong. Please try again! 😊"
        return jsonify({"reply": msg, "tool_calls": [], "had_error": True}), 200


if __name__ == "__main__":
    print("[Kapi] Starting Kapruka AI Agent...")
    print(f"[MCP]  {KAPRUKA_MCP_URL}")
    print(f"[AI]   {model_name or 'NOT CONFIGURED'}")
    app.run(debug=True, port=5000, threaded=True)