  -- ENABLE POSTGIS for Geospatial queries
  CREATE EXTENSION IF NOT EXISTS postgis;

  -- 1. USERS TABLE (Extends Supabase Auth)
  CREATE TABLE public.profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    full_name TEXT NOT NULL,
    avatar_url TEXT,
    role TEXT CHECK (role IN ('traveler', 'hotel_admin', 'restaurant_admin')) DEFAULT 'traveler',
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
  );

  -- Enable RLS for Profiles
  ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Public profiles are viewable by everyone." ON public.profiles FOR SELECT USING (true);
  CREATE POLICY "Users can insert their own profile." ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
  CREATE POLICY "Users can update own profile." ON public.profiles FOR UPDATE USING (auth.uid() = id);

  -- Trigger to create profile on signup
  CREATE OR REPLACE FUNCTION public.handle_new_user() 
  RETURNS TRIGGER AS $$
  BEGIN
    INSERT INTO public.profiles (id, full_name, avatar_url)
    VALUES (new.id, new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'avatar_url');
    RETURN new;
  END;
  $$ LANGUAGE plpgsql SECURITY DEFINER;

  CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

  -- 2. HOTELS TABLE
  CREATE TABLE public.hotels (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    description TEXT,
    location GEOGRAPHY(POINT, 4326),  -- Stores Lat/Lng
    address TEXT NOT NULL,
    contact_email TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
  );

  ALTER TABLE public.hotels ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Hotels are viewable by everyone." ON public.hotels FOR SELECT USING (true);
  CREATE POLICY "Owners can insert hotels." ON public.hotels FOR INSERT WITH CHECK (auth.uid() = owner_id);
  CREATE POLICY "Owners can update own hotels." ON public.hotels FOR UPDATE USING (auth.uid() = owner_id);

  -- 3. RESTAURANTS TABLE
  CREATE TABLE public.restaurants (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    cuisine_type TEXT,
    location GEOGRAPHY(POINT, 4326), -- Stores Lat/Lng
    address TEXT NOT NULL,
    contact_email TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
  );

  ALTER TABLE public.restaurants ENABLE ROW LEVEL SECURITY;
  CREATE POLICY "Restaurants are viewable by everyone." ON public.restaurants FOR SELECT USING (true);
  CREATE POLICY "Owners can insert restaurants." ON public.restaurants FOR INSERT WITH CHECK (auth.uid() = owner_id);
  CREATE POLICY "Owners can update own restaurants." ON public.restaurants FOR UPDATE USING (auth.uid() = owner_id);

  -- 4. BOOKINGS TABLE (Polymorphic for both Hotels and Restaurants)
  CREATE TABLE public.bookings (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
    service_type TEXT CHECK (service_type IN ('hotel', 'restaurant')) NOT NULL,
    hotel_id UUID REFERENCES public.hotels(id) ON DELETE CASCADE,
    restaurant_id UUID REFERENCES public.restaurants(id) ON DELETE CASCADE,
    scheduled_time TIMESTAMP WITH TIME ZONE NOT NULL,
    actual_eta TIMESTAMP WITH TIME ZONE,
    status TEXT CHECK (status IN ('pending', 'confirmed', 'delayed', 'cancelled', 'completed')) DEFAULT 'pending',
    party_size INT DEFAULT 1,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
  );

  -- Ensure a booking points to either a hotel OR a restaurant, not both or neither
  ALTER TABLE public.bookings ADD CONSTRAINT check_booking_target CHECK (
    (service_type = 'hotel' AND hotel_id IS NOT NULL AND restaurant_id IS NULL) OR
    (service_type = 'restaurant' AND restaurant_id IS NOT NULL AND hotel_id IS NULL)
  );

  -- Booking RLS: Users can see their own bookings; Businesses can see bookings assigned to them.
  ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;

  CREATE POLICY "Users can view their own bookings" 
  ON public.bookings FOR SELECT 
  USING (auth.uid() = user_id);

  CREATE POLICY "Users can create their own bookings" 
  ON public.bookings FOR INSERT 
  WITH CHECK (auth.uid() = user_id);

  CREATE POLICY "Users can update their own bookings" 
  ON public.bookings FOR UPDATE 
  USING (auth.uid() = user_id);

  -- Set up Realtime for the Bookings table so the UI can listen for ETA/status changes
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bookings;
