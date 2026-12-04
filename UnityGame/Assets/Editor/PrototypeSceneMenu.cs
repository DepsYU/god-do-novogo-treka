using System;
using System.IO;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace NewTrack.UnityPrototype.Editor
{
    public static class PrototypeSceneMenu
    {
        private const string SceneFolder = "Assets/Scenes";
        private const string ScenePath = SceneFolder + "/PartPrototype.unity";

        [MenuItem("New Track/Open or Create Part Prototype")]
        private static void OpenFromMenu()
        {
            if (EditorSceneManager.SaveCurrentModifiedScenesIfUserWantsTo()) PrepareScene();
        }

        [MenuItem("New Track/Open or Create Part Prototype", true)]
        private static bool CanOpenFromMenu() => !EditorApplication.isPlayingOrWillChangePlaymode;

        public static void PrepareScene()
        {
            if (File.Exists(ScenePath)) EditorSceneManager.OpenScene(ScenePath);
            else
            {
                if (!AssetDatabase.IsValidFolder(SceneFolder)) AssetDatabase.CreateFolder("Assets", "Scenes");
                var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
                new GameObject("Прототип части").AddComponent<PartPrototype>();
                if (!EditorSceneManager.SaveScene(scene, ScenePath))
                    throw new InvalidOperationException("Не удалось сохранить сцену прототипа.");
            }

            var scenes = EditorBuildSettings.scenes;
            if (Array.Exists(scenes, scene => scene.path == ScenePath)) return;
            var configured = new EditorBuildSettingsScene[scenes.Length + 1];
            Array.Copy(scenes, configured, scenes.Length);
            configured[scenes.Length] = new EditorBuildSettingsScene(ScenePath, true);
            EditorBuildSettings.scenes = configured;
        }
    }
}
