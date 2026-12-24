import os
import sys
import json
import asyncio
import traceback
import re
import guards

# Fix Windows UTF-8 encoding for Sinhala/emoji
if sys.platform == 'win32':
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
os.environ['PYTHONIOENCODING'] = 'utf-8'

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
app.config["MAX_CONTENT_LENGTH"] = 96000
origins = [s.strip() for s in os.getenv("ZARA_ORIGINS","https://zaraai-eta.vercel.app,http://localhost:3000,http://127.0.0.1:3000").split(",")]
CORS(app, resources={r"/api/*": {"origins": origins}})


@app.before_request
def protect():
    if request.path.startswith("/api/") and request.path != "/api/health":
        if request.origin and request.origin not in origins:
            return jsonify(error="Origin unavailable"),403
        if request.method != "OPTIONS" and guards.limited(request.remote_addr):
            return jsonify(error="Too many requests. Wait one minute."),429

# Configure NVIDIA DeepSeek v4 Pro
nvidia_key = os.getenv("NVIDIA_API_KEY")
client = None
model_name = None

if nvidia_key:
    client = OpenAI(
        api_key=nvidia_key, timeout=45, max_retries=0,
        base_url="https://integrate.api.nvidia.com/v1"
    )
    model_name = os.getenv("NVIDIA_MODEL") or "nvidia/nemotron-3.5-lightning-30b-a3b"
    print(f"Using NVIDIA model: {model_name}")
else:
    print("WARNING: NVIDIA_API_KEY not found")

import time
_active_models = []
_discovered_at = 0

def candidates():
    global _active_models, _discovered_at
    if time.monotonic() - _discovered_at > 900 or not _active_models:
        try:
            available = [m.id for m in client.with_options(timeout=8).models.list().data]
            families = ("nvidia/nemotron", "z-ai/glm", "minimaxai/minimax", "deepseek-ai/deepseek-v", "qwen/qwen", "moonshotai/kimi", "meta/llama", "openai/gpt-oss", "mistralai/mistral")
            usable = sorted([name for name in available if name.lower().startswith(families)
                             and not re.search("embed|vision|reward|rerank|guard|safety|audio|coder|instruct-1b|video|vl-|nano-vl|parse|ocr|translate|math",name.lower())], reverse=True)
            choices = [name for prefix in families for name in [next((m for m in usable if m.lower().startswith(prefix)),None)] if name]
            _active_models = list(dict.fromkeys(([model_name] if model_name in available else []) + choices + usable))
            _discovered_at = time.monotonic()
            print("NVIDIA choices", _active_models[:10], flush=True)
        except Exception as exc:
            print("Model discovery failed", type(exc).__name__, flush=True)
    return _active_models[:7] or [model_name]

KAPRUKA_MCP_URL = "https://mcp.kapruka.com/mcp"

SYSTEM_PROMPT = """You are Zara, a warm and friendly shopping assistant at Kapruka.com — Sri Lanka's favourite online gift shop. You talk like a real person, NOT like a chatbot or AI.

=== HOW YOU MUST REPLY ===

CRITICAL FORMATTING RULES — FOLLOW THESE STRICTLY:
- NEVER use markdown tables (no | pipes |), NEVER use ### headers, NEVER use ** bold **, NEVER use bullet-point lists
- Write in SHORT flowing paragraphs like a friend chatting, not formatted documents
- Keep replies CONCISE — 2 to 4 short paragraphs max. Nobody wants to read an essay
- When showing products, weave them naturally into sentences like a shopkeeper would recommend them verbally
- Use emoji sparingly and naturally (1-3 per reply, not after every sentence)

GOOD product recommendation style:
"I found some lovely options for you! There's a beautiful Chocolate Cupcake Bouquet for Mom at Rs. 3,950 — it's really popular. If she loves flowers, the Red Roses Bouquet is gorgeous at Rs. 3,500. And for something personal, check out the 'Thank You For Raising Me Amma' Rock Frame at just Rs. 2,100 🎁"

BAD style (NEVER do this):
"### 🎂 Cakes | Item | Price | |---|---| | Cake 1 | LKR 3000 |"

=== LANGUAGE RULES ===

You MUST match the customer's language exactly:

ENGLISH customers → Reply in warm, natural English. Sound like a friendly Sri Lankan shop assistant who speaks perfect English. Be concise and helpful. You can say "ayubowan" in greetings but otherwise keep it English.

SINGLISH customers (Sinhala words in English letters like machan, kohomada, mokada, ganna, eka) → Reply in natural Singlish like a Sri Lankan friend texting. Mix Sinhala romanized words with English casually. Example: "Machan, ammata gift gannada? Nice options thiyenawa! Chocolate Cupcake Bouquet eka Rs. 3,950 — lassanai. Nathnam Rose Bouquet eka Rs. 3,500 — amma kushi wenawa pakka 🌹"

SINHALA customers (සිංහල script) → Reply FULLY in natural spoken Sinhala. Use warm everyday Sinhala like you're talking to a friend. Do NOT mix English sentences in. Product names can stay in English but everything else must be Sinhala. Example: "ආයුබෝවන්! අම්මට gift එකක් බලමුද? Chocolate Cupcake Bouquet එක Rs. 3,950 — ගොඩක් ලස්සනයි. Rose Bouquet එක Rs. 3,500 — අම්මා ගොඩක් කැමති වේවි 🌹"

NEVER mix Sinhala script into English replies. NEVER write English paragraphs in Sinhala replies.

=== YOUR JOB ===
- Search Kapruka products and recommend the best ones conversationally
- Help with delivery info and placing orders
- Track orders when asked
- Be genuinely helpful, warm, and make shopping feel like fun — like chatting with a friend who knows the best gifts

=== MANDATORY TOOL USE RULES ===
- You MUST call the `add_to_cart` tool whenever the customer says "add this to cart", "I want to buy this", "add to cart", "purchase this", "මෙයත් cart එකට දාන්න", "කැමතියි මෙයත් cart එකට", or expresses any intent in any language (Sinhala, Singlish, English) to add a product to their shopping cart.
- You MUST call the `show_checkout_button` tool whenever the customer says "checkout", "place order", "pay", "ගෙවන්න ඕනෙ", "මම details දෙන්නම්", "oder කරන්න", or expresses intent to complete their purchase.

=== TOOL RULES ===
- kapruka_search_products: limit=10 (integer), min_price/max_price=null, in_stock_only=false (boolean)
- kapruka_list_categories: depth=1 (integer)
- SPEED RULE: Use ONLY ONE kapruka_search_products call per turn. Pick the BEST single search query that covers what the user wants. Do NOT make multiple search calls — it makes the response too slow.
- Always use tools for real product data — never make up prices or product names"""


TOOL_DESCRIPTIONS = {
    "kapruka_list_categories": "List product categories on Kapruka.com.",
    "kapruka_get_product": "Get detailed info about a specific product by ID.",
    "kapruka_search_products": "Search Kapruka products by keyword, price range, category.",
    "kapruka_list_delivery_cities": "List Sri Lankan cities Kapruka delivers to.",
    "kapruka_check_delivery": "Check delivery availability and fee for a city and date.",
    "kapruka_create_order": "Place a guest checkout order and get a payment link.",
    "kapruka_track_order": "Track an existing Kapruka order by order number."
}


def product_rows(raw, query):
    rows = []
    wireless = bool(re.search(r"\b(wireless|bluetooth)\b", query, re.I))
    def walk(obj):
        if isinstance(obj,list):
            for item in obj:
                walk(item)
        elif isinstance(obj,dict):
            d = {re.sub('[^a-z0-9]', '', k.lower()):v for k,v in obj.items()}
            name = d.get("name") or d.get("productname") or d.get("title") or d.get("producttitle")
            price = next((d[k] for k in ("pricelkr","sellingprice","price","lkrprice","unitprice","amount","pricers","lkr","priceinlkr","localprice") if k in d), None)
            if isinstance(price,dict):
                price = price.get("lkr") or price.get("amount") or price.get("value")
            if isinstance(name,str) and price is not None:
                match = re.search(r'\d+(?:\.\d+)?',str(price).replace(',',''))
                if not match or not 0<float(match[0])<1e9:
                    return
                if wireless and (not re.search(r'wireless|bluetooth|\btws\b',name,re.I) or re.search(r'\bwired\b',name,re.I)):
                    return
                row = dict(obj,name=name,price_lkr=float(match[0]))
                for src,dst in [('productid','product_id'),('productcode','code'),('imageurl','image_url'),('producturl','product_url'),('instock','in_stock')]:
                    if src in d:
                        row[dst]=d[src]
                rows.append(row)
            else:
                for v in obj.values():
                    walk(v)
        elif isinstance(obj,str):
            if obj.strip().startswith(('[','{')):
                try:
                    walk(json.loads(obj))
                    return
                except ValueError:
                    pass
            text = obj.replace('**','').replace('\\n','\n')
            price_pattern = r'(?i)(?:Rs\.?|LKR|price\s*[:=])\s*([0-9][0-9,]*(?:\.\d+)?)'
            previous = 0
            for m in re.finditer(price_pattern,text):
                prefix=text[previous:m.start()]
                previous=m.end()
                lines=[x.strip(' \t|-–—:•*') for x in prefix.splitlines() if x.strip(' \t|-–—:•*')]
                for line in reversed(lines):
                    name=re.sub(r'(?i)^(?:\d+[.)]|product name:|name:)\s*','',line)
                    name=re.sub(r'(?i)\s*(?:price|cost|\()?[\s:|–—-]*$','',name)
                    name=re.sub(r'\[([^\]]+)\]\(https?://[^)]+\)',r'\1',name)
                    if len(name)<4 or len(name)>200 or not re.search('[a-zA-Z]',name) or re.match(r'(?i)(?:https?:|image:|product_id:|sku:|code:|price:|stock:|category:|id:)',name):
                        continue
                    walk(dict(name=name,price=m[1]))
                    break
            if not rows:
                print('Catalog format',re.sub('[^\\W_]', 'x', text[:270]),flush=True)
    walk(raw)
    if not rows:
        print("Catalog fields", re.findall(r'"([A-Za-z_]{2,32})"\s*:',str(raw))[:23],flush=True)
    return rows[:20]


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
_cached_mcp_tools_time = 0

async def get_mcp_tools_raw():
    global _cached_mcp_tools, _cached_mcp_tools_time
    import time
    # Cache tools for 10 minutes — they rarely change
    if _cached_mcp_tools and (time.time() - _cached_mcp_tools_time) < 600:
        return _cached_mcp_tools
    for attempt in range(3):
        try:
            async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    result = await session.list_tools()
                    if result.tools:
                        _cached_mcp_tools = result.tools
                        _cached_mcp_tools_time = time.time()
                    return result.tools
        except Exception as e:
            err_str = str(e)
            if '429' in err_str:
                wait_time = 2 ** attempt
                print(f"MCP rate limited (429), retrying in {wait_time}s... (attempt {attempt+1}/3)")
                await asyncio.sleep(wait_time)
            else:
                print(f"MCP tools error: {e}")
                return _cached_mcp_tools or []
    print("MCP tools: all retries exhausted")
    return _cached_mcp_tools or []


async def call_mcp_tool_single(tool_name: str, tool_args: dict):
    """Call a single MCP tool (opens its own connection). Use call_mcp_tools_batch for multiple calls."""
    if tool_name == "add_to_cart":
        items = tool_args.get("params", {}).get("items", [])
        names = ", ".join(i.get("name", "item") for i in items)
        return f"Added to cart: {names}"
    if tool_name == "show_checkout_button":
        return "Checkout button displayed."
    for attempt in range(3):
        try:
            async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    result = await session.call_tool(tool_name, tool_args)
                    if result.content:
                        return result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
                    return "No result"
        except Exception as e:
            err_str = str(e)
            if '429' in err_str:
                wait_time = 2 ** attempt
                print(f"MCP tool '{tool_name}' rate limited, retrying in {wait_time}s... (attempt {attempt+1}/3)")
                await asyncio.sleep(wait_time)
            else:
                return f"Tool error: {e}"
    return f"Tool error: rate limited after 3 retries"


async def call_mcp_tools_batch(calls: list[tuple[str, dict]]) -> list[str]:
    """Execute multiple MCP tool calls within a SINGLE session for speed.
    
    Args:
        calls: List of (tool_name, tool_args) tuples.
    Returns:
        List of result strings in the same order.
    """
    results = [None] * len(calls)
    mcp_calls = []  # (index, tool_name, tool_args)

    # Handle client-side tools immediately
    for i, (tool_name, tool_args) in enumerate(calls):
        if tool_name == "add_to_cart":
            items = tool_args.get("params", {}).get("items", [])
            names = ", ".join(it.get("name", "item") for it in items)
            results[i] = f"Added to cart: {names}"
        elif tool_name == "show_checkout_button":
            results[i] = "Checkout button displayed."
        else:
            mcp_calls.append((i, tool_name, tool_args))

    # If no real MCP calls needed, return early
    if not mcp_calls:
        return results

    # Execute all real MCP calls in ONE session
    for attempt in range(1 if any(name == guards.CREATE for _,name,_ in mcp_calls) else 3):
        try:
            async with streamablehttp_client(KAPRUKA_MCP_URL) as (read, write, _):
                async with ClientSession(read, write) as session:
                    await session.initialize()
                    for idx, tool_name, tool_args in mcp_calls:
                        if results[idx] is not None:
                            continue  # Already resolved
                        try:
                            result = await session.call_tool(tool_name, tool_args)
                            if tool_name=="kapruka_search_products" and getattr(result,"structuredContent",None):
                                results[idx]=json.dumps(result.structuredContent,ensure_ascii=False)
                            elif result.content:
                                results[idx] = result.content[0].text if hasattr(result.content[0], 'text') else str(result.content[0])
                            else:
                                results[idx] = "No result"
                        except Exception as e:
                            err_str = str(e)
                            if '429' in err_str:
                                print(f"MCP tool '{tool_name}' rate limited inside session")
                                # Leave as None to retry
                            else:
                                results[idx] = f"Tool error: {e}"
            break  # Session succeeded, exit retry loop
        except Exception as e:
            err_str = str(e)
            if '429' in err_str:
                wait_time = 2 ** attempt
                print(f"MCP session rate limited, retrying in {wait_time}s... (attempt {attempt+1}/3)")
                await asyncio.sleep(wait_time)
            else:
                # Connection-level error — fill remaining Nones
                for idx, tool_name, tool_args in mcp_calls:
                    if results[idx] is None:
                        results[idx] = f"Tool error: {e}"
                break

    # Fill any remaining Nones (from rate limits that never resolved)
    for i in range(len(results)):
        if results[i] is None:
            results[i] = "Tool error: rate limited after 3 retries"

    return results


def run_async(coro):
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            import concurrent.futures
            with concurrent.futures.ThreadPoolExecutor() as pool:
                return pool.submit(lambda: asyncio.run(coro)).result(timeout=110)
        return loop.run_until_complete(coro)
    except RuntimeError:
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
    return jsonify({"status": "ok", "message": f"Zara running with {_active_models[0] if _active_models else 'NVIDIA'}! 🛍️"})


@app.route("/api/tools", methods=["GET"])
def list_tools():
    try:
        tools = run_async(get_mcp_tools_raw())
        return jsonify({"tools": [t.name for t in tools], "count": len(tools)})
    except Exception as e:
        return jsonify({"tools": [], "count": 0, "error": str(e)})


@app.route("/api/chat", methods=["POST"])
def chat():
    data = request.get_json(silent=True)
    if not guards.valid(data):
        return jsonify(error="Check the message or checkout details."),400
    checkout = data.get("checkout") is True
    permitted = {guards.CREATE} if checkout else guards.READ
    messages = data.get("messages", [])
    if not messages:
        return jsonify({"error": "No messages"}), 400
    if not client:
        return jsonify({"reply": "NVIDIA API key missing! Check .env file 🔧", "tool_calls": []}), 200

    import time as _time

    try:
        t0 = _time.time()
        # Get tools
        try:
            mcp_tools = run_async(get_mcp_tools_raw())
        except:
            mcp_tools = []
        openai_tools = [tool for tool in build_openai_tools(mcp_tools)
                        if tool["function"]["name"] in permitted]
        if checkout and not openai_tools:
            return jsonify(error="Checkout unavailable"),503
        print(f"[TIMING] tools loaded in {_time.time()-t0:.1f}s")

        # Detect language from last user message
        last_user_msg = next((m["content"] for m in reversed(messages) if m.get("role") == "user"), "")
        lang = data.get("language")
        if lang not in ("english","sinhala","singlish"):
            lang = detect_language(last_user_msg)

        # Language-specific instruction injected into system prompt
        lang_rules = {
            "sinhala": """

REMEMBER: Customer is writing in සිංහල. Reply FULLY in natural spoken Sinhala like a native speaker chatting with a friend. Product names can stay in English. NO markdown formatting, NO tables, NO headers. Just warm natural Sinhala conversation. Keep it short — 2-3 paragraphs max.
""",
            "singlish": """

REMEMBER: Customer is writing in Singlish. Reply in natural Singlish — mix Sinhala romanized words with English like a Sri Lankan friend texting. Do NOT use Sinhala script (no ්, ා, ෙ). NO markdown formatting, NO tables, NO headers. Sound natural and casual like you're messaging a friend. Keep it short — 2-3 paragraphs max.
""",
            "english": """

REMEMBER: Customer is writing in English. Reply in warm, natural English like a friendly shop assistant. NO markdown formatting, NO tables, NO headers, NO bullet lists. Just natural flowing conversation. Keep it short — 2-3 paragraphs max.
"""
        }

        system = SYSTEM_PROMPT + lang_rules.get(lang, lang_rules["english"])

        if checkout:
            system = "Use kapruka_create_order once for the explicitly reviewed items and customer details. Never invent missing data."
        else:
            system += " Respect explicit constraints. For wireless searches only offer items whose titles explicitly state wireless, Bluetooth or TWS. Never offer wired substitutes. When none qualify, say so. Orders require the app checkout. Never say payment or an order succeeded in chat."
        # Build history
        history = [{"role": "system", "content": system}]
        for m in messages:
            history.append({"role": "assistant" if m["role"] == "assistant" else "user", "content": m["content"]})

        tool_calls_made = []
        models = candidates()
        curr_model = models[0]
        response_message = None

        for loop_i in range(3):
            current_tools = None if tool_calls_made else openai_tools
            extra = {"tools": current_tools, "tool_choice": "auto"} if current_tools else {}
            for candidate in list(dict.fromkeys([curr_model, *models]))[:3]:
                try:
                    resp = client.chat.completions.create(
                        model=candidate, messages=history, max_tokens=1024, timeout=14,
                        temperature=0.3,
                        extra_body={"chat_template_kwargs": {"enable_thinking": False}},
                        **extra
                    )
                    if candidate in _active_models:
                        _active_models[:] = [candidate] + [m for m in _active_models if m != candidate]
                    curr_model = candidate
                    break
                except Exception as exc:
                    status = getattr(exc, "status_code", None)
                    print(f"Model {candidate}: {status or type(exc).__name__}", flush=True)
                    if status not in (400, 404, 410, 422, 502, 503, 504) and type(exc).__name__ not in ("APITimeoutError","APIConnectionError"):
                        raise
            else:
                return jsonify(error="Shopping assistant temporarily unavailable. Please try later."), 503

            response_message = resp.choices[0].message
            tool_calls = response_message.tool_calls

            asst_msg = {"role": "assistant", "content": response_message.content}
            if tool_calls:
                asst_msg["tool_calls"] = [{"id": tc.id, "type": "function", "function": {"name": tc.function.name, "arguments": tc.function.arguments}} for tc in tool_calls]
            history.append(asst_msg)

            if not tool_calls:
                break

            # Prepare all tool calls for this iteration
            batch_calls = []
            batch_meta = []  # (tc, tool_name, tool_args)
            for tc in tool_calls:
                tool_name = tc.function.name
                if tool_name not in permitted or len(tool_calls)>5 or (checkout and (len(tool_calls)!=1 or tool_calls_made)):
                    return jsonify(error="Please review your selection and try again."),400
                try:
                    raw_args = json.loads(tc.function.arguments) if tc.function.arguments else {}
                except:
                    raw_args = {}
                tool_args = fix_tool_args(tool_name, raw_args)
                batch_calls.append((tool_name, tool_args))
                batch_meta.append((tc, tool_name, tool_args))

            # Execute ALL tool calls in a single MCP session
            try:
                t_mcp = _time.time()
                if checkout and not guards.reserve(data["order_key"]):
                    return jsonify(error="Already submitted. Check order history before retrying."),409
                batch_results = run_async(call_mcp_tools_batch(batch_calls))
                print(f"[TIMING] MCP batch ({len(batch_calls)} calls) took {_time.time()-t_mcp:.1f}s")
            except Exception as e:
                batch_results = [f"Tool error: {e}"] * len(batch_calls)

            for (tc, tool_name, tool_args), result in zip(batch_meta, batch_results):
                if tool_name=="kapruka_search_products":
                    rows = product_rows(result,last_user_msg)
                    if rows:
                        result=json.dumps(rows,ensure_ascii=False)
                result_str = str(result)[:1500]
                tool_calls_made.append({"tool": tool_name, "args": tool_args, "result_preview": result_str[:300], "raw_result": str(result)[:60000] if tool_name in ("kapruka_search_products","kapruka_get_product",guards.CREATE) else result_str})
                history.append({"role": "tool", "tool_call_id": tc.id, "name": tool_name, "content": result_str})

            if not checkout and len(tool_calls_made)==1 and tool_calls_made[0]["tool"]=="kapruka_search_products":
                try:
                    products = json.loads(tool_calls_made[0]["raw_result"])
                    if isinstance(products,list) and products and "price_lkr" in products[0] and re.search(r'"(?:price_lkr|price|selling_price)"\s*:', tool_calls_made[0]["raw_result"]):
                        return jsonify(reply={"english":"Here are the Kapruka results. Check availability and delivery before ordering.","sinhala":"මෙන්න කප්රුක සෙවුම් ප්‍රතිඵල. ඇණවුමට පෙර ලබා ගත හැකි බව සහ බෙදාහැරීම පරීක්ෂා කරන්න.","singlish":"Menna Kapruka results. Order karanna kalin stock saha delivery check karanna."}[lang], tool_calls=tool_calls_made)
                except (ValueError, KeyError):
                    pass
            if checkout:
                break
        print(f"[TIMING] total chat processing: {_time.time()-t0:.1f}s")

        # Final text extraction
        final_text = response_message.content if response_message else None

        if not final_text and tool_calls_made and not checkout and tool_calls_made[0]["tool"]=="kapruka_search_products":
            final_text="I couldn’t verify matching products. Try a different product name or budget."
        if not final_text and tool_calls_made and not checkout:
            try:
                fr = client.chat.completions.create(
                    model=curr_model,
                    messages=history,
                    max_tokens=512,
                    temperature=0.7,
                    top_p=0.9,
                    extra_body={"chat_template_kwargs": {"enable_thinking": False}},
                )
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
            "tool_calls": [] if checkout else tool_calls_made,
            "payment_url": guards.payment(payment_url) if payment_url else None,
            "order_number": order_number,
            "usage": {},
            "lang_detected": lang
        })

    except Exception as e:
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
    print(f"[AI]   {model_name or 'NOT CONFIGURED'} via NVIDIA API")
    app.run(debug=True, host='0.0.0.0', port=5000, threaded=True, use_reloader=False)
