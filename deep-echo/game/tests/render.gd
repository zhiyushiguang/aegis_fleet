extends SceneTree

# Reproducible rendering fixture, not a player UI automation test.
func _initialize() -> void:
	call_deferred("prepare")

func prepare() -> void:
	change_scene_to_file("res://main.tscn")
	await process_frame
	await process_frame
	var game := current_scene
	game.save_path = "res://evidence/.render_save.json"
	game.settings_path = "res://evidence/.render_settings.json"
	game._new_run()
	game.ship.position = DeepEchoMission.SITE_POSITIONS[0] + Vector3(0, 5, 24)
	game.ship.velocity = Vector3.ZERO
	game.mission.position = game.ship.position
	game.mission.discovered[0] = true
	game.yaw = 0
	game.pitch = -0.12
	game._update_camera(1)
	game.ocean.spawn_ping(game.ship.position)
	game.hud.toast_time = 0
	game.set_physics_process(false)
	print("RENDER FIXTURE: real 3D engine at A approach; viewport=", root.size)
