import 'package:flame/cache.dart';
import 'package:flame/components.dart';
import 'package:flame_tiled/flame_tiled.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:tiled/tiled.dart' as tiled;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('study_hub.tmx loads with all 6 zones and seat anchors', () async {
    final tiledComp = await TiledComponent.load(
      'maps/study_hub.tmx',
      Vector2.all(32),
      prefix: 'assets/',
      images: Images(prefix: 'assets/tiles/final/'),
    );

    final map = tiledComp.tileMap.map;
    expect(map.width, 40);
    expect(map.height, 24);
    expect(map.tilesets.first.name, 'studyhub_final');

    final zonesLayer = map.layerByName('zones') as tiled.ObjectGroup?;
    final seatsLayer = map.layerByName('seats') as tiled.ObjectGroup?;
    expect(zonesLayer, isNotNull);
    expect(seatsLayer, isNotNull);
    expect(zonesLayer!.objects.length, 7); // 6 study/lounge zones + lobby
    expect(seatsLayer!.objects.length, greaterThanOrEqualTo(25));
  });
}
