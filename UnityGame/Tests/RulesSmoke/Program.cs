using System;
using System.IO;
using System.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using NewTrack.UnityPrototype;

CheckPermit();
CheckAcceptedCleaning();
CheckVictory();
CheckDefeat();
CheckUnityScriptSyntax(args.Length > 0 ? args[0] : Path.Combine(Environment.CurrentDirectory, "UnityGame"));
Console.WriteLine("PASS 4 gameplay checks and Unity source syntax");

static void CheckPermit()
{
    var rules = new PrototypeRules();
    Require(rules.RequestPermit() == PermitResult.DutyPending, "A new game must deny leave.");
    Require(!rules.FinishDuty(), "Duty cannot be signed before taking it.");
    Require(rules.TakeDuty(), "Duty must be available.");
    Require(rules.RequestPermit() == PermitResult.DutyPending, "An open duty cannot unlock the gate.");
    Require(rules.FinishDuty(), "Duty must be sealable at the register.");
    Require(rules.RequestPermit() == PermitResult.Granted && rules.HasPermit, "Completed duty must unlock leave.");
    Require(rules.RequestPermit() == PermitResult.AlreadyGranted, "The same permit must not be issued again.");
}

static void CheckAcceptedCleaning()
{
    var rules = new PrototypeRules();
    Require(!rules.FinishCleaning(), "Cleaning should require a task.");
    Require(rules.OfferBout() && rules.AcceptCleaning(), "An offered chore should be possible.");
    Require(!rules.StartBout(), "Accepting removes the choice to fight.");
    Require(rules.FinishCleaning() && rules.CleaningStatus == Cleaning.Done, "Accepted cleaning must finish.");
    Require(!rules.FinishCleaning(), "Cleaning should finish only once.");
}

static void CheckVictory()
{
    var rules = new PrototypeRules();
    Require(rules.OfferBout() && rules.StartBout(), "A bout must start after the offer.");
    var fight = new BoutTiming();
    fight.Step(0.01f, 4f, true, true);
    Require(fight.RivalMarks == 3 && fight.HeroSwing > 0f, "A distant swing must animate without touching the rival.");
    fight.Step(0.48f, 1.5f, false, true);
    Require(fight.RivalMarks == 3, "Facing away must prevent contact.");
    for (int action = 0; action < 3; action++)
        fight.Step(0.48f, 1.5f, true, true);
    Require(fight.Finished && fight.HeroWon, "Three nearby successful actions must win.");
    Require(rules.EndBout(true) && rules.CleaningStatus == Cleaning.Cancelled, "Victory cancels the chore.");
    Require(rules.Respect == 1 && !rules.EndBout(true) && rules.Respect == 1, "The outcome must apply exactly once.");
}

static void CheckDefeat()
{
    var rules = new PrototypeRules();
    Require(rules.OfferBout() && rules.StartBout(), "A bout must start after the offer.");
    var fight = new BoutTiming();
    for (int frame = 0; frame < 300 && !fight.Finished; frame++)
        fight.Step(0.02f, 1.15f, true, false);
    Require(fight.Finished && !fight.HeroWon, "Staying in reach without acting must lose.");
    Require(rules.EndBout(false) && rules.CleaningStatus == Cleaning.Required, "Defeat makes the chore mandatory.");
    Require(rules.Respect == 0 && rules.FinishCleaning(), "Defeat must leave a route back to normal play.");
    Require(rules.TakeDuty() && rules.FinishDuty() && rules.RequestPermit() == PermitResult.Granted,
        "Defeat must not block duty or leave.");
}

static void CheckUnityScriptSyntax(string projectPath)
{
    string[] sources = Directory.GetFiles(Path.Combine(projectPath, "Assets"), "*.cs", SearchOption.AllDirectories);
    Require(sources.Length > 0, "Unity scripts were not found.");
    var parse = new CSharpParseOptions(LanguageVersion.CSharp9);
    foreach (string source in sources)
    {
        var errors = CSharpSyntaxTree.ParseText(File.ReadAllText(source), parse, source).GetDiagnostics()
            .Where(item => item.Severity == DiagnosticSeverity.Error).ToArray();
        Require(errors.Length == 0, string.Join(Environment.NewLine, errors.Select(error => error.ToString())));
    }
}

static void Require(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}
