"""Tests for DiscoveryService pre-save qualification gate."""

import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from app.services.discovery_service import DiscoveryService


@pytest.mark.asyncio
async def test_disqualified_candidate_is_not_persisted():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None
    db.query.return_value.filter.return_value.all.return_value = []
    enricher = MagicMock()
    enricher.enrich_lead = AsyncMock(return_value={
        "emails": [],
        "phones": [],
        "social_profiles": [],
        "source_evidence": [],
    })

    b_data = {
        "business_name": "No Website Pathlab",
        "category": "Pathology Lab",
        "website": "",
        "phone": "+919999999999",
        "city": "Hyderabad",
    }

    with patch("app.services.lead_service.LeadService.create_or_update_lead", new_callable=AsyncMock) as mock_create:
        res = await DiscoveryService._enrich_qualify_and_persist(db=db, b_data=b_data, enricher=enricher)
        assert res["qualified"] is False
        assert res["score"] < 60
        mock_create.assert_not_called()


@pytest.mark.asyncio
async def test_qualified_candidate_is_persisted_and_auto_processed():
    db = MagicMock()
    db.query.return_value.filter.return_value.first.return_value = None
    db.query.return_value.filter.return_value.all.return_value = []
    enricher = MagicMock()
    enricher.enrich_lead = AsyncMock(return_value={
        "emails": [{"email": "hello@qualityclinic.in", "source_url": "https://qualityclinic.in"}],
        "phones": [{"original": "+919876543210", "normalized": "+919876543210"}],
        "social_profiles": [{"platform": "INSTAGRAM", "profile_url": "https://instagram.com/qualityclinic"}],
        "source_evidence": [],
    })

    fake_lead = MagicMock()
    fake_lead.id = "11111111-1111-1111-1111-111111111111"
    fake_lead.business_name = "Quality Dental Clinic"
    fake_lead.category = "Dental Clinic"
    fake_lead.website = "https://qualityclinic.in"
    fake_lead.phone = "+919876543210"
    fake_lead.city = "Pune"
    fake_lead.state = "MH"
    fake_lead.country = "India"
    fake_lead.source_provider = "local_maps_scraper"

    b_data = {
        "business_name": "Quality Dental Clinic",
        "category": "Dental Clinic",
        "website": "https://qualityclinic.in",
        "phone": "+919876543210",
        "city": "Pune",
    }

    with patch("app.services.automation_settings_service.AutomationSettingsService.get_min_score_for_crm", return_value=60), \
         patch("app.services.lead_service.LeadService.create_or_update_lead", new_callable=AsyncMock, return_value=fake_lead) as mock_create, \
         patch("app.services.lead_service.LeadService.add_enrichment_data") as mock_add_enrich, \
         patch("app.services.webhook_service.WebhookService.dispatch"), \
         patch("app.services.lead_automation_orchestrator.LeadAutomationOrchestrator.process_single_lead", new_callable=AsyncMock, return_value={"success": True}) as mock_orch:
        res = await DiscoveryService._enrich_qualify_and_persist(db=db, b_data=b_data, enricher=enricher)
        assert res["qualified"] is True
        assert res["score"] >= 90
        mock_create.assert_called_once()
        mock_add_enrich.assert_called_once()
        mock_orch.assert_called_once()


def test_geo_expansion_country_state_city():
    from app.providers.discovery.orchestrator import MultiSourceDiscoveryOrchestrator

    india_hubs = MultiSourceDiscoveryOrchestrator.expand_locations("India", 200)
    assert len(india_hubs) >= 10
    assert any("Mumbai" in h for h in india_hubs)
    assert any("Bangalore" in h for h in india_hubs)

    up_hubs = MultiSourceDiscoveryOrchestrator.expand_locations("Uttar Pradesh", 100)
    assert len(up_hubs) >= 4
    assert any("Noida" in h for h in up_hubs)

    city_hubs = MultiSourceDiscoveryOrchestrator.expand_locations("Pune", 50)
    assert city_hubs == ["Pune"]

    assert MultiSourceDiscoveryOrchestrator._matches_requested_country(
        {"state": "Indiana", "country": "United States", "phone": "+13179557579"}, "India"
    ) is False
    assert MultiSourceDiscoveryOrchestrator._matches_requested_country(
        {"state": "Maharashtra", "country": "India", "phone": "+919876543210"}, "India"
    ) is True


def test_sanitize_blocks_placeholders_and_clean_location():
    from app.services.email_verifier import EmailVerifierService
    from app.providers.discovery.local_maps_provider import LocalMapsScraperProvider

    assert EmailVerifierService.sanitize_email("you@company.com") is None
    assert EmailVerifierService.sanitize_email("example@mysite.com") is None
    assert EmailVerifierService.sanitize_email("diag@2x-100.jpg") is None
    assert EmailVerifierService.sanitize_email("u003einfo@driveaway.in") == "info@driveaway.in"

    p = LocalMapsScraperProvider()
    city, state, country = p._parse_location('"postal_code": "226007", "state": "Uttar Pradesh", India', "Lucknow, India")
    assert city is None or "postal_code" not in city.lower()
