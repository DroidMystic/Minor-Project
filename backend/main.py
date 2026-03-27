import os
import json
from datetime import datetime, timedelta
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from supabase import create_client, Client
from dotenv import load_dotenv

# We use the new Google GenAI SDK
from google import genai
from google.genai import types

# Load .env from backend dir, or fallback to root dir
env_path = os.path.join(os.path.dirname(__file__), '.env')
if not os.path.exists(env_path):
    env_path = os.path.join(os.path.dirname(__file__), '..', '.env')
load_dotenv(dotenv_path=env_path)

app = FastAPI(title="Nexus AI Microservice", version="1.0")

# Enable CORS for the Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # In production, restrict to your frontend domain
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Connect to Supabase
SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_KEY") # Ensure this is the service_role key for full access
# Note: For production use, strict RLS and JWT handling should be implemented.
if not SUPABASE_URL or not SUPABASE_KEY:
    print("WARNING: Supabase credentials not found in .env")
    supabase: Client = None
else:
    supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

# Connect to Gemini
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
if GEMINI_API_KEY:
    ai_client = genai.Client(api_key=GEMINI_API_KEY)
else:
    print("WARNING: GEMINI_API_KEY not found in .env")
    ai_client = None


class ChatRequest(BaseModel):
    user_id: str
    message: str

@app.get("/")
def health_check():
    return {"status": "ok", "service": "Nexus AI Microservice"}

@app.post("/chat")
def analyze_chat(request: ChatRequest):
    if not ai_client or not supabase:
        raise HTTPException(status_code=500, detail="Services not fully configured.")

    # 1. Fetch user's current active bookings as context for the AI
    bookings_response = supabase.table('bookings')\
        .select('id, service_type, scheduled_time, status, hotels(name), restaurants(name)')\
        .eq('user_id', request.user_id)\
        .in_('status', ['pending', 'confirmed'])\
        .execute()
    
    itinerary = []
    for b in bookings_response.data:
        b_name = b['hotels']['name'] if b['service_type'] == 'hotel' else b['restaurants']['name']
        itinerary.append(f"[{b['id']}] {b_name} at {b['scheduled_time']} (Status: {b['status']})")
    
    itinerary_context = "\n".join(itinerary) if itinerary else "User has no active reservations."

    # 2. Construct the Gemini Prompt
    system_instruction = f"""
    You are 'Nexus', an intelligent AI travel concierge. 
    Your goal is to assist the user with recommendations and modifying reservations based on traffic or delays.

    THE USER'S CURRENT ITINERARY:
    {itinerary_context}

    INSTRUCTIONS:
    Respond concisely to the user.
    If the user mentions they are delayed, stuck in traffic, or need a reservation pushed back, you should:
    1. Acknowledge the delay and reassure them.
    2. Format your final line EXACTLY like this JSON string (on a new line):
       {{"action": "delay_booking", "booking_id": "<the id>", "minutes": 30}}
    (Make sure to guess the correct booking ID from the itinerary context if they don't specify).
    """

    try:
        response = ai_client.models.generate_content(
            model='gemini-2.5-flash',
            contents=request.message,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.3
            )
        )
        ai_text = response.text

        # 3. Simple heuristic to execute "Tool Calls" if the AI outputted our JSON format
        if '{"action"' in ai_text:
            try:
                # Find the JSON block
                json_start = ai_text.rfind('{')
                json_end = ai_text.rfind('}') + 1
                cmd = json.loads(ai_text[json_start:json_end])
                
                # Strip the json BEFORE executing DB logic to hide it from the user unconditionally
                cleaned_ai_text = ai_text[:json_start].strip()
                ai_text = cleaned_ai_text if cleaned_ai_text else "I've handled that for you."
                
                if cmd.get("action") == "delay_booking":
                    booking_id = cmd.get("booking_id")
                    
                    target_booking = None
                    if booking_id and booking_id.strip() != "":
                        target_booking = next((b for b in bookings_response.data if b['id'] == booking_id), None)
                    elif bookings_response.data:
                        # Fallback: if Gemini fails to output the exact UUID, just delay their very next scheduled booking
                        target_booking = bookings_response.data[0]
                        booking_id = target_booking['id']
                        
                    if target_booking:
                        old_time = datetime.fromisoformat(target_booking['scheduled_time'].replace("Z", "+00:00"))
                        new_time = old_time + timedelta(minutes=cmd.get("minutes", 30))
                        
                        # Update the database (This triggers the Frontend Realtime WebSocket!)
                        supabase.table('bookings').update({
                            'scheduled_time': new_time.isoformat(),
                            'status': 'delayed'
                        }).eq('id', booking_id).execute()
                        
                        ai_text += "\n✅ (Syncing live ETA updates to your dashboard)"
                    else:
                        ai_text += "\n⚠️ (No active bookings found to delay on your current itinerary)"

            except Exception as parse_e:
                print("Failed to auto-execute action:", parse_e)

        return {"reply": ai_text}

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/simulate_traffic")
def auto_delay_all_bookings(user_id: str = Body(..., embed=True)):
    """
    A webhook that an external Maps API would hit when it detects a major accident on the user's route.
    It automatically pushes all upcoming bookings back by 45 minutes to prevent reservation loss.
    """
    if not supabase:
        raise HTTPException(status_code=500, detail="Database not connected.")
        
    try:
        # Fetch active bookings
        res = supabase.table('bookings').select('id, scheduled_time').eq('user_id', user_id).in_('status', ['pending', 'confirmed']).execute()
        
        updated_count = 0
        for b in res.data:
            current_time = datetime.fromisoformat(b['scheduled_time'].replace("Z", "+00:00"))
            delayed_time = current_time + timedelta(minutes=45)
            
            # Update ETAs
            supabase.table('bookings').update({
                'scheduled_time': delayed_time.isoformat(),
                'status': 'delayed'
            }).eq('id', b['id']).execute()
            updated_count += 1
            
        return {"message": f"Traffic event processed. {updated_count} ETA's automatically adjusted in real-time."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
