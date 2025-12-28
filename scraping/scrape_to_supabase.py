#!/usr/bin/env python3
"""
Scrape SpareRoom listings and seed to Supabase with embeddings.
Usage: python scrape_to_supabase.py [--limit 50] [--offset 0]
"""

import os
import re
import json
import asyncio
import argparse
import time
from pathlib import Path
from dataclasses import dataclass
from typing import Optional

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from supabase import create_client
from openai import AsyncOpenAI

# Load env
env_path = Path(__file__).parent.parent / "supabase" / "functions" / ".env.local"
load_dotenv(env_path)

SUPABASE_URL = os.getenv("SUPABASE_URL") or "http://127.0.0.1:54321"
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

# SpareRoom request config
HEADERS = {
    "accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "accept-language": "en-GB,en;q=0.9",
    "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
}


@dataclass
class Listing:
    flatshare_id: str
    room_type: Optional[str] = None
    rent: Optional[int] = None
    location: Optional[str] = None
    postcode: Optional[str] = None
    detail: Optional[str] = None
    available: Optional[str] = None
    bills_included: Optional[str] = None
    couples_ok: Optional[str] = None
    deposit: Optional[int] = None
    furnishings: Optional[str] = None
    gender: Optional[str] = None
    living_room: Optional[str] = None
    minimum_term: Optional[str] = None
    occupation: Optional[str] = None
    num_flatmates: Optional[int] = None
    parking: Optional[str] = None
    pets_ok: Optional[str] = None
    property_type: Optional[str] = None
    images: list[str] = None

    def __post_init__(self):
        if self.images is None:
            self.images = []

    def to_dict(self) -> dict:
        return {k: v for k, v in self.__dict__.items() if v is not None}


def fetch_listing_ids_page(offset: int = 0) -> list[str]:
    """Fetch listing IDs from a single SpareRoom London search results page."""
    params = {
        "offset": str(offset),
        "sort_by": "by_day",
        "mode": "list",
        "flatshare_type": "offered",
        "location_type": "area",
        "search_results": "/flatshare/london",
    }

    response = requests.get(
        "https://www.spareroom.co.uk/flatshare/london",
        params=params,
        headers=HEADERS,
        timeout=30
    )
    response.raise_for_status()

    # Extract flatshare IDs
    flatshare_ids = re.findall(r'flatshare_id=(\d+)', response.text)
    unique_ids = list(dict.fromkeys(flatshare_ids))
    return unique_ids


def fetch_all_listing_ids(target: int = 1000) -> list[str]:
    """Fetch listing IDs by paginating through SpareRoom search results."""
    all_ids: set[str] = set()
    offset = 0
    page_size = 10  # SpareRoom pagination increment
    max_empty_pages = 3  # Stop after consecutive empty pages
    empty_count = 0

    print(f"Fetching listing IDs (target={target})...")

    while len(all_ids) < target:
        try:
            page_ids = fetch_listing_ids_page(offset)
            new_ids = set(page_ids) - all_ids

            if not new_ids:
                empty_count += 1
                if empty_count >= max_empty_pages:
                    print(f"No new listings found after {max_empty_pages} pages, stopping.")
                    break
            else:
                empty_count = 0
                all_ids.update(new_ids)
                print(f"  Offset {offset}: +{len(new_ids)} new IDs (total: {len(all_ids)})")

            offset += page_size
            time.sleep(0.3)  # Rate limit between pages

        except Exception as e:
            print(f"  Error at offset {offset}: {e}")
            offset += page_size
            continue

    result = list(all_ids)[:target]
    print(f"Collected {len(result)} unique listing IDs")
    return result


def parse_listing(html: str, flatshare_id: str) -> Listing:
    """Parse listing details from HTML."""
    soup = BeautifulSoup(html, "html.parser")
    listing = Listing(flatshare_id=flatshare_id)

    # Description
    desc_elem = soup.find("p", class_="detaildesc")
    if desc_elem:
        listing.detail = desc_elem.get_text(strip=True)

    # Key features (property type, location, postcode)
    key_features = soup.find("ul", class_="key-features")
    if key_features:
        features = key_features.find_all("li", class_="key-features__feature")
        for i, f in enumerate(features):
            text = f.get_text(strip=True)
            if i == 0:
                listing.property_type = text
            elif i == 1:
                listing.location = text
            elif i == 2:
                listing.postcode = text.split()[0] if text else text

    # Feature sections
    feature_sections = soup.find_all("section", class_="feature")
    for section in feature_sections:
        classes = section.get("class", [])

        # Price section
        if "feature--price_room_only" in classes:
            feature_list = section.find("dl", class_="feature-list")
            if feature_list:
                key_elem = feature_list.find("dt", class_="feature-list__key")
                value_elem = feature_list.find("dd", class_="feature-list__value")
                if key_elem:
                    rent_text = key_elem.get_text(strip=True)
                    # Parse rent value (e.g., "£750 pcm" -> 750)
                    rent_match = re.search(r'£(\d+(?:,\d+)?)', rent_text)
                    if rent_match:
                        rent_val = int(rent_match.group(1).replace(",", ""))
                        # Weekly rent (pw) needs conversion to monthly
                        if "pw" in rent_text.lower():
                            rent_val = int(rent_val * 4.33)
                        listing.rent = rent_val
                if value_elem:
                    room_text = value_elem.get_text(strip=True)
                    # Normalize room type
                    if room_text.lower() in ("double", "double room"):
                        listing.room_type = "Double room"
                    elif room_text.lower() in ("single", "single room"):
                        listing.room_type = "Single room"
                    elif "en suite" in room_text.lower() or "ensuite" in room_text.lower():
                        listing.room_type = "Double room (en-suite)"
                    else:
                        listing.room_type = room_text
            continue

        # Other features
        feature_list = section.find("dl", class_="feature-list")
        if feature_list:
            keys = feature_list.find_all("dt", class_="feature-list__key")
            values = feature_list.find_all("dd", class_="feature-list__value")
            for k, v in zip(keys, values):
                key_text = " ".join(k.get_text(strip=True).split())
                value_text = v.get_text(strip=True)
                key_name = key_text.lower().replace(" ", "_").replace("?", "").replace("#", "num").replace("/", "_")

                # Map to listing fields
                if key_name == "available":
                    listing.available = value_text
                elif key_name == "minimum_term":
                    listing.minimum_term = value_text
                elif key_name == "furnishings":
                    listing.furnishings = value_text
                elif key_name in ("bills_included", "bills_inc"):
                    listing.bills_included = value_text
                elif key_name in ("deposit", "deposit_(room_1)"):
                    deposit_match = re.search(r'£?(\d+(?:,\d+)?)', value_text)
                    if deposit_match:
                        listing.deposit = int(deposit_match.group(1).replace(",", ""))
                elif key_name == "couples_ok":
                    listing.couples_ok = value_text
                elif key_name == "pets_ok":
                    listing.pets_ok = value_text
                elif key_name == "parking":
                    listing.parking = value_text
                elif key_name in ("looking_for", "gender"):
                    listing.gender = value_text
                elif key_name in ("occupation", "occupation_preferred"):
                    listing.occupation = value_text
                elif key_name == "living_room":
                    listing.living_room = value_text
                elif key_name in ("num_flatmates", "current_flatmates"):
                    num_match = re.search(r'(\d+)', value_text)
                    if num_match:
                        listing.num_flatmates = int(num_match.group(1))

    # Images
    photo_links = soup.find_all("a", class_="photo-gallery__thumbnail-link")
    listing.images = [link.get("href") for link in photo_links if link.get("href")]

    return listing


def fetch_listing_details(flatshare_id: str) -> Optional[Listing]:
    """Fetch and parse a single listing."""
    params = {"flatshare_id": flatshare_id}

    try:
        response = requests.get(
            "https://www.spareroom.co.uk/flatshare/flatshare_detail.pl",
            params=params,
            headers=HEADERS,
            timeout=30
        )
        response.raise_for_status()
        return parse_listing(response.text, flatshare_id)
    except Exception as e:
        print(f"  Error fetching {flatshare_id}: {e}")
        return None


def scrape_listings(listing_ids: list[str]) -> list[Listing]:
    """Scrape listing details for given IDs."""
    listings = []
    failed = 0

    for i, flatshare_id in enumerate(listing_ids):
        print(f"  [{i+1}/{len(listing_ids)}] Fetching {flatshare_id}...")
        listing = fetch_listing_details(flatshare_id)
        if listing and listing.rent:  # Only include listings with rent
            listings.append(listing)
        else:
            failed += 1
        time.sleep(0.5)  # Rate limit

    print(f"Successfully scraped {len(listings)} listings ({failed} failed/no rent)")
    return listings


async def generate_embeddings(openai_client: AsyncOpenAI, texts: list[str]) -> list[list[float]]:
    """Generate embeddings for texts."""
    print(f"Generating embeddings for {len(texts)} texts...")
    response = await openai_client.embeddings.create(
        model="text-embedding-3-small",
        input=texts
    )
    return [d.embedding for d in response.data]


def build_summary(listing: Listing) -> str:
    """Build searchable summary for embedding."""
    parts = [
        listing.room_type or "Room",
        f"in {listing.location or 'London'}",
        f"- £{listing.rent}/month." if listing.rent else "",
        (listing.detail or "")[:300]
    ]
    return " ".join(filter(None, parts))


async def seed_to_supabase(listings: list[Listing]):
    """Seed listings to Supabase with embeddings."""
    if not all([SUPABASE_URL, SUPABASE_KEY, OPENAI_API_KEY]):
        raise ValueError("Missing env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, OPENAI_API_KEY")

    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
    openai_client = AsyncOpenAI(api_key=OPENAI_API_KEY)

    # Build embedding texts (JSON for semantic richness)
    texts = [json.dumps(l.to_dict()) for l in listings]

    # Generate embeddings in batches of 100
    all_embeddings = []
    batch_size = 100
    for i in range(0, len(texts), batch_size):
        batch = texts[i:i + batch_size]
        embeddings = await generate_embeddings(openai_client, batch)
        all_embeddings.extend(embeddings)

    # Prepare records
    records = []
    for i, listing in enumerate(listings):
        record = {
            "id": listing.flatshare_id,
            "title": f"{listing.room_type or 'Room'} in {listing.location or 'London'}",
            "price": listing.rent or 0,
            "location": listing.location or "",
            "summary": build_summary(listing),
            "json_data": listing.to_dict(),
            "images": listing.images,
            "embedding": all_embeddings[i]
        }
        records.append(record)

    # Upsert to Supabase
    print(f"Upserting {len(records)} listings to Supabase...")
    result = supabase.table("listings").upsert(records).execute()
    print(f"Done! Upserted {len(result.data)} listings.")


async def main():
    parser = argparse.ArgumentParser(description="Scrape SpareRoom and seed to Supabase")
    parser.add_argument("--target", type=int, default=1000, help="Target number of listings to scrape")
    args = parser.parse_args()

    print(f"Scraping up to {args.target} listings...")

    # Step 1: Collect listing IDs by paginating through search results
    listing_ids = fetch_all_listing_ids(target=args.target)

    if not listing_ids:
        print("No listing IDs found!")
        return

    # Step 2: Fetch details for each listing
    listings = scrape_listings(listing_ids)

    if not listings:
        print("No listings scraped!")
        return

    # Step 3: Generate embeddings and upsert to Supabase
    await seed_to_supabase(listings)


if __name__ == "__main__":
    asyncio.run(main())
