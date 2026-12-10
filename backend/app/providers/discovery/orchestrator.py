"""Multi-source business discovery orchestrator."""

from typing import Dict, Any, List, Optional
import asyncio
import re

from app.providers.discovery.base import BaseDiscoveryProvider
from app.providers.discovery.serpapi_provider import SerpApiProvider
from app.providers.discovery.apify_provider import ApifyMapsProvider
from app.providers.discovery.google_places_provider import GooglePlacesProvider
from app.providers.discovery.local_maps_provider import LocalMapsScraperProvider


class MultiSourceDiscoveryOrchestrator(BaseDiscoveryProvider):
    """
    Coordinates multi-source discovery across Local Google Maps Scraper,
    Google Places API, SerpAPI, and Apify.
    """

    def __init__(self):
        self.local_maps_provider = LocalMapsScraperProvider()
        self.serpapi_provider = SerpApiProvider()
        self.apify_provider = ApifyMapsProvider()
        self.google_places_provider = GooglePlacesProvider()

    def get_provider(self, name: str) -> Optional[BaseDiscoveryProvider]:
        """Resolve a specific provider instance by identifier or alias."""
        key = (name or "").lower()
        if key in ["local_maps", "local_maps_scraper", "local", "google_maps_kit", "google_map_scraper"]:
            return self.local_maps_provider
        if key in ["google_places", "places"]:
            return self.google_places_provider
        if key in ["serpapi", "serp"]:
            return self.serpapi_provider
        if key in ["apify"]:
            return self.apify_provider
        return None

    def is_configured(self) -> bool:
        """Check if at least one discovery provider is configured."""
        return (
            self.local_maps_provider.is_configured()
            or self.google_places_provider.is_configured()
            or self.serpapi_provider.is_configured()
            or self.apify_provider.is_configured()
        )

    def get_name(self) -> str:
        """Get provider name."""
        return "multi_source"

    COUNTRY_HUBS: Dict[str, List[str]] = {
        "india": [
            "Mumbai, India", "Delhi NCR, India", "Bangalore, India", "Hyderabad, India",
            "Pune, India", "Chennai, India", "Kolkata, India", "Ahmedabad, India",
            "Jaipur, India", "Chandigarh, India", "Surat, India", "Lucknow, India",
            "Kochi, India", "Indore, India", "Nagpur, India", "Coimbatore, India",
            "Vadodara, India", "Visakhapatnam, India", "Bhopal, India", "Patna, India",
            "Bhubaneswar, India", "Ludhiana, India", "Nashik, India", "Rajkot, India",
            "Madurai, India", "Vijayawada, India", "Guwahati, India", "Thiruvananthapuram, India",
            "Noida, India", "Gurugram, India",
            "Agra, India", "Varanasi, India", "Kanpur, India", "Meerut, India",
            "Prayagraj, India", "Amritsar, India", "Jalandhar, India", "Udaipur, India",
            "Jodhpur, India", "Kota, India", "Raipur, India", "Ranchi, India",
            "Dehradun, India", "Mysuru, India", "Mangaluru, India", "Hubli, India",
            "Salem, India", "Tiruchirappalli, India", "Thrissur, India", "Kozhikode, India",
            "Warangal, India", "Guntur, India", "Aurangabad, India", "Kolhapur, India",
            "Siliguri, India", "Jamshedpur, India",
        ],
        "usa": [
            "New York, USA", "Los Angeles, USA", "Chicago, USA", "Houston, USA",
            "Miami, USA", "San Francisco, USA", "Dallas, USA", "Atlanta, USA",
        ],
        "united states": [
            "New York, USA", "Los Angeles, USA", "Chicago, USA", "Houston, USA",
            "Miami, USA", "San Francisco, USA", "Dallas, USA", "Atlanta, USA",
        ],
        "uk": ["London, UK", "Manchester, UK", "Birmingham, UK", "Leeds, UK", "Edinburgh, UK"],
        "united kingdom": ["London, UK", "Manchester, UK", "Birmingham, UK", "Leeds, UK"],
        "uae": ["Dubai, UAE", "Abu Dhabi, UAE", "Sharjah, UAE"],
        "canada": ["Toronto, Canada", "Vancouver, Canada", "Montreal, Canada", "Calgary, Canada"],
        "australia": ["Sydney, Australia", "Melbourne, Australia", "Brisbane, Australia", "Perth, Australia"],
    }

    STATE_HUBS: Dict[str, List[str]] = {
        "uttar pradesh": ["Lucknow, Uttar Pradesh", "Noida, Uttar Pradesh", "Kanpur, Uttar Pradesh", "Varanasi, Uttar Pradesh", "Agra, Uttar Pradesh", "Ghaziabad, Uttar Pradesh"],
        "up": ["Lucknow, Uttar Pradesh", "Noida, Uttar Pradesh", "Kanpur, Uttar Pradesh", "Varanasi, Uttar Pradesh", "Agra, Uttar Pradesh"],
        "maharashtra": ["Mumbai, Maharashtra", "Pune, Maharashtra", "Nagpur, Maharashtra", "Nashik, Maharashtra", "Thane, Maharashtra"],
        "karnataka": ["Bangalore, Karnataka", "Mysore, Karnataka", "Mangalore, Karnataka", "Hubli, Karnataka"],
        "gujarat": ["Ahmedabad, Gujarat", "Surat, Gujarat", "Vadodara, Gujarat", "Rajkot, Gujarat"],
        "rajasthan": ["Jaipur, Rajasthan", "Udaipur, Rajasthan", "Jodhpur, Rajasthan", "Kota, Rajasthan"],
        "tamil nadu": ["Chennai, Tamil Nadu", "Coimbatore, Tamil Nadu", "Madurai, Tamil Nadu"],
        "telangana": ["Hyderabad, Telangana", "Warangal, Telangana"],
        "kerala": ["Kochi, Kerala", "Thiruvananthapuram, Kerala", "Kozhikode, Kerala"],
        "madhya pradesh": ["Indore, Madhya Pradesh", "Bhopal, Madhya Pradesh", "Gwalior, Madhya Pradesh"],
        "west bengal": ["Kolkata, West Bengal", "Siliguri, West Bengal"],
        "delhi": ["New Delhi, Delhi", "South Delhi, Delhi", "Dwarka, Delhi", "Rohini, Delhi"],
        "punjab": ["Chandigarh, Punjab", "Ludhiana, Punjab", "Amritsar, Punjab"],
        "haryana": ["Gurugram, Haryana", "Faridabad, Haryana", "Panipat, Haryana"],
    }

    @classmethod
    def expand_locations(cls, location: str, target_limit: int) -> List[str]:
        """
        Expand country or state queries into balanced regional city hubs so pan-India
        or state-wide searches don't get stuck in a single city.
        """
        loc_clean = (location or "").strip()
        loc_key = loc_clean.lower()

        if loc_key in cls.COUNTRY_HUBS:
            hubs = cls.COUNTRY_HUBS[loc_key]
            # Use enough hubs to cover target_limit without unnecessary overhead
            needed_hubs = min(len(hubs), max(4, (target_limit // 15) + 1))
            return hubs[:needed_hubs]

        if loc_key in cls.STATE_HUBS:
            hubs = cls.STATE_HUBS[loc_key]
            needed_hubs = min(len(hubs), max(3, (target_limit // 15) + 1))
            return hubs[:needed_hubs]

        return [loc_clean]

    @staticmethod
    def _matches_requested_country(business: Dict[str, Any], requested_location: str) -> bool:
        """Filter out wrong-country matches (e.g. Indiana US when searching 'India')."""
        req = (requested_location or "").lower()
        if "india" in req:
            state = (business.get("state") or "").lower()
            country = (business.get("country") or "").lower()
            phone = (business.get("phone") or "").strip()
            if state in ("indiana", "in") or "united states" in country or phone.startswith("+1"):
                return False
        return True

    async def discover_businesses(
        self,
        query: str,
        location: str,
        radius_km: Optional[float] = None,
        limit: int = 50,
        preferred_provider: Optional[str] = None,
        wave: int = 0,
    ) -> Dict[str, Any]:
        """
        Discover businesses across exact city, state hubs, or country hubs.
        Supports `wave` (0..4) for multi-wave expansion when qualification skips require more raw candidates.
        """
        sub_locations = self.expand_locations(location, limit)
        wave_queries = [
            [query],
            [f"best {query}", f"{query} service"],
            [f"{query} agency", f"{query} company"],
            [f"top {query}", f"{query} provider"],
            [f"{query} center", f"{query} near me"],
        ]
        if wave > 0:
            query_variants = wave_queries[min(wave, len(wave_queries) - 1)]
        else:
            query_variants = [query]
            if limit > 60:
                query_variants.extend([f"best {query}", f"top {query}", f"{query} service", f"{query} company"])

        if len(sub_locations) > 1:
            # Rotate hub slice on higher waves so we hit fresh Tier-2/3 cities first
            if wave == 1 and len(sub_locations) > 25:
                ordered_hubs = sub_locations[25:] + sub_locations[:25]
            else:
                ordered_hubs = sub_locations
            per_hub_limit = max(25, min(100, (limit // len(ordered_hubs)) + 25))
            all_businesses: List[Dict[str, Any]] = []
            job_ids: List[str] = []
            sem = asyncio.Semaphore(4)

            async def _fetch_hub(q_var: str, sub_loc: str):
                async with sem:
                    try:
                        return sub_loc, await self._discover_single_location(
                            query=q_var,
                            location=sub_loc,
                            radius_km=radius_km,
                            limit=per_hub_limit,
                            preferred_provider=preferred_provider,
                        )
                    except Exception as e:
                        print(f"[DiscoveryOrchestrator] Hub '{sub_loc}' ({q_var}) notice: {e}")
                        return sub_loc, {}

            for q_variant in query_variants:
                for i in range(0, len(ordered_hubs), 4):
                    chunk = ordered_hubs[i:i + 4]
                    results = await asyncio.gather(*[_fetch_hub(q_variant, loc) for loc in chunk])
                    for _, sub_res in results:
                        for b in sub_res.get("businesses", []):
                            if self._matches_requested_country(b, location):
                                all_businesses.append(b)
                        if sub_res.get("provider_job_id"):
                            job_ids.append(str(sub_res["provider_job_id"]))

                    if len(self._deduplicate_businesses(all_businesses)) >= limit:
                        break
                if len(self._deduplicate_businesses(all_businesses)) >= limit:
                    break

            final_list = self._deduplicate_businesses(all_businesses)[:limit]
            return {
                "businesses": final_list,
                "provider_job_id": ",".join(job_ids[:5]) or "multi_hub_job",
                "total_found": len(final_list),
                "hubs_searched": ordered_hubs,
            }

        # Single-city / specific location: expand with query variants if limit > 60
        all_single: List[Dict[str, Any]] = []
        single_job_ids: List[str] = []
        for q_variant in query_variants:
            res = await self._discover_single_location(q_variant, location, radius_km, min(limit, 100), preferred_provider)
            for b in res.get("businesses", []):
                if self._matches_requested_country(b, location):
                    all_single.append(b)
            if res.get("provider_job_id"):
                single_job_ids.append(str(res["provider_job_id"]))
            if len(self._deduplicate_businesses(all_single)) >= limit:
                break

        filtered = self._deduplicate_businesses(all_single)[:limit]
        return {
            "businesses": filtered,
            "provider_job_id": ",".join(single_job_ids[:5]) or "single_loc_job",
            "total_found": len(filtered),
        }

    async def _discover_single_location(
        self,
        query: str,
        location: str,
        radius_km: Optional[float] = None,
        limit: int = 50,
        preferred_provider: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Discover businesses for a single location from preferred provider or multi-source hybrid.
        """
        provider_name = (preferred_provider or "local_maps").lower()

        # 1. Local Google Maps Scraper Kit (Priority #1: Zero cost, unlimited local scraper)
        if provider_name in ["local_maps", "local_maps_scraper", "local", "google_maps_kit", "google_map_scraper"]:
            if self.local_maps_provider.is_configured():
                try:
                    local_res = await self.local_maps_provider.discover_businesses(query, location, radius_km, limit)
                    if local_res and local_res.get("businesses"):
                        return local_res
                    print("[DiscoveryOrchestrator] Local Maps Scraper returned 0 results. Cascading to paid providers fallback...")
                except Exception as e:
                    print(f"[DiscoveryOrchestrator] Local Maps Scraper failed ({e}). Cascading to paid providers fallback...")
            elif not (self.google_places_provider.is_configured() or self.serpapi_provider.is_configured() or self.apify_provider.is_configured()):
                # When explicitly requested and only provider available, call to surface actionable error
                return await self.local_maps_provider.discover_businesses(query, location, radius_km, limit)

        # 2. Direct Official Google Places API
        if provider_name in ["google_places", "google_maps", "places"] and self.google_places_provider.is_configured():
            return await self.google_places_provider.discover_businesses(query, location, radius_km, limit)

        # 3. SerpAPI only (fast default)
        if provider_name == "serpapi" and self.serpapi_provider.is_configured():
            return await self.serpapi_provider.discover_businesses(query, location, radius_km, limit)

        # 4. Apify only
        if provider_name == "apify" and self.apify_provider.is_configured():
            return await self.apify_provider.discover_businesses(query, location, radius_km, limit)

        # 5. Multi-source hybrid: Prioritize Local Maps Scraper, then Google Places / SerpAPI, fallback to Apify
        all_businesses: List[Dict[str, Any]] = []
        job_ids = []

        if self.local_maps_provider.is_configured():
            try:
                res = await self.local_maps_provider.discover_businesses(query, location, radius_km, limit)
                all_businesses.extend(res.get("businesses", []))
                job_ids.append(f"local_maps:{res.get('provider_job_id')}")
            except Exception as e:
                print(f"[DiscoveryOrchestrator] Local Maps Scraper discovery error: {e}")

        if not all_businesses and self.google_places_provider.is_configured():
            try:
                res = await self.google_places_provider.discover_businesses(query, location, radius_km, limit)
                all_businesses.extend(res.get("businesses", []))
                job_ids.append(f"google_places:{res.get('provider_job_id')}")
            except Exception as e:
                print(f"[DiscoveryOrchestrator] Google Places discovery error: {e}")

        if not all_businesses and self.serpapi_provider.is_configured():
            try:
                res = await self.serpapi_provider.discover_businesses(query, location, radius_km, limit)
                all_businesses.extend(res.get("businesses", []))
                job_ids.append(f"serpapi:{res.get('provider_job_id')}")
            except Exception as e:
                print(f"[DiscoveryOrchestrator] SerpAPI discovery error: {e}")

        # If others found nothing and Apify is configured, use Apify as fallback
        if not all_businesses and self.apify_provider.is_configured():
            try:
                res = await self.apify_provider.discover_businesses(query, location, radius_km, limit=limit)
                all_businesses.extend(res.get("businesses", []))
                job_ids.append(f"apify:{res.get('provider_job_id')}")
            except Exception as e:
                print(f"[DiscoveryOrchestrator] Apify fallback error: {e}")

        # Deduplicate businesses by name and location/domain
        unique_businesses = self._deduplicate_businesses(all_businesses)

        return {
            "businesses": unique_businesses[:limit],
            "provider_job_id": ",".join(job_ids) or "multi_source_job",
            "total_found": len(unique_businesses[:limit]),
        }

    def normalize_business(self, raw_data: Dict[str, Any]) -> Dict[str, Any]:
        """Normalize is delegated to individual providers."""
        return raw_data

    def _deduplicate_businesses(self, businesses: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        """Deduplicate businesses based on clean business name and website/phone."""
        seen_keys = set()
        deduped = []

        for b in businesses:
            name = (b.get("business_name") or "").lower()
            clean_name = re.sub(r'[^a-z0-9]', '', name)
            website = (b.get("website") or "").lower()
            
            # Key based on clean name + domain or city
            key = (clean_name, website or b.get("city", "").lower())
            if clean_name and key not in seen_keys:
                seen_keys.add(key)
                deduped.append(b)

        return deduped

