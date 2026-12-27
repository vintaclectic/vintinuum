# Agent world Blender mockup

`agent_world_mockup.py` is the source-of-truth scene generator for a first 3D blockout of the Vintinuum agent society. It lays out four districts, a central consciousness spire, six named agent citizens, relationship threads, and an inset navigable grid.

Run it from Blender 3.x:

```sh
blender --background --python tools/blender/agent_world_mockup.py
```

The script writes `/tmp/agent_world_mockup.blend` and `/tmp/agent_world_mockup.png`. The output is intentionally generated rather than committed as a binary so the world can be iterated in version control and rendered on the target Blender machine.
