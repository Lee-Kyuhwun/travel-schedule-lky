-- SNS 카드 사진: Google 사진 대신 한국어 위키백과 문서 대표 이미지를 쓴다.
-- 문서명만 저장하며, 실제 이미지 URL·작가·라이선스는 /api/v1/city-image 가 Commons 에서 확인한다.
-- 이미 wiki 값이 있는 행은 덮어쓰지 않는다(수집 스크립트가 채운 값 보존).
update discovery_places set wiki = '오사카성'
where place_key = 'osaka:castle' and wiki is null;

update discovery_places set wiki = '구로몬 시장'
where place_key = 'osaka:kuromon' and wiki is null;

update discovery_places set wiki = '신사이바시'
where place_key = 'osaka:shinsaibashi' and wiki is null;

update discovery_places set wiki = '후시미 이나리 신사'
where place_key = 'kyoto:inari' and wiki is null;

update discovery_places set wiki = '니시키 시장'
where place_key = 'kyoto:nishiki' and wiki is null;

update discovery_places set wiki = '도다이지'
where place_key = 'nara:todaiji' and wiki is null;

update discovery_places set wiki = '가스가타이샤'
where place_key = 'nara:kasuga' and wiki is null;
