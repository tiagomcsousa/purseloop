package io.github.tiagomcsousa.purseloop;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.domain.JavaClasses;
import com.tngtech.archunit.core.importer.ClassFileImporter;
import com.tngtech.archunit.core.importer.ImportOption;
import io.github.tiagomcsousa.purseloop.identity.SpaceOwned;
import io.github.tiagomcsousa.purseloop.identity.UserOwned;
import jakarta.persistence.Entity;
import org.junit.jupiter.api.Test;
import org.springframework.data.repository.Repository;

/** Inside a module. ModularityTests checks the boundaries between them. */
class StructureTests {

    private static final String DOMAIN = "..internal.domain..";
    private static final String APPLICATION = "..internal.application..";
    private static final String WEB = "..internal.web..";

    private final JavaClasses production = new ClassFileImporter()
            .withImportOption(new ImportOption.DoNotIncludeTests())
            .importPackagesOf(PurseloopApplication.class);

    @Test
    void theDomainDoesNotKnowTheOtherLayers() {
        noClasses()
                .that()
                .resideInAPackage(DOMAIN)
                .should()
                .dependOnClassesThat()
                .resideInAnyPackage(APPLICATION, WEB)
                .check(production);
    }

    @Test
    void theApplicationDoesNotKnowTheWeb() {
        noClasses()
                .that()
                .resideInAPackage(APPLICATION)
                .should()
                .dependOnClassesThat()
                .resideInAPackage(WEB)
                .check(production);
    }

    @Test
    void theWebDoesNotUseRepositories() {
        noClasses()
                .that()
                .resideInAPackage(WEB)
                .should()
                .dependOnClassesThat()
                .areAssignableTo(Repository.class)
                .check(production);
    }

    @Test
    void topicsOfADomainHaveNoCycles() {
        slices().matching("..(*).internal.domain.(*)..")
                .should()
                .beFreeOfCycles()
                .check(production);
    }

    @Test
    void whatTopicsShareDoesNotKnowThem() {
        noClasses()
                .that()
                .resideInAPackage("..finance.internal.domain")
                .should()
                .dependOnClassesThat()
                .resideInAPackage("..finance.internal.domain.*..")
                .check(production);
    }

    @Test
    void entitiesOutsideIdentityAreFilteredBySpaceOrUser() {
        classes()
                .that()
                .areAnnotatedWith(Entity.class)
                .and()
                .resideOutsideOfPackage("..purseloop.identity..")
                .should()
                .beAssignableTo(SpaceOwned.class)
                .orShould()
                .beAssignableTo(UserOwned.class)
                .check(production);
    }
}
